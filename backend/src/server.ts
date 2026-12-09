import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import * as dotenv from "dotenv";
import * as crypto from "crypto";
import jwt from "jsonwebtoken";
import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  parseUnits,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base, baseSepolia } from "viem/chains";
import { RandomfiDatabase } from "./db";

dotenv.config();

const PORT = Number(process.env.PORT || "4100");
const DB_PATH = process.env.DB_PATH || "./data/randomfi.sqlite";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");
const CHAIN_ID = Number(process.env.CHAIN_ID || "84532");
const RPC_URL =
  process.env.RPC_URL || (CHAIN_ID === 8453 ? "https://mainnet.base.org" : "https://sepolia.base.org");
const TOKEN_ADDRESS = (process.env.TOKEN_ADDRESS || "").trim();
const CLAIM_SIGNER_PRIVATE_KEY = (process.env.CLAIM_SIGNER_PRIVATE_KEY || "").trim();

const FAUCET_AMOUNT_RFI = Number(process.env.FAUCET_AMOUNT_RFI || "100");
const FAUCET_COOLDOWN_SECONDS = Number(process.env.FAUCET_COOLDOWN_SECONDS || "86400");
const ENTRY_FEE_RFI = Number(process.env.ENTRY_FEE_RFI || "10");
const ROUND_DURATION_SECONDS = Number(process.env.ROUND_DURATION_SECONDS || "600");
const MIN_WITHDRAW_RFI = Number(process.env.MIN_WITHDRAW_RFI || "100");
const MAX_WITHDRAW_RFI = Number(process.env.MAX_WITHDRAW_RFI || "10000");
const VOUCHER_TTL_SECONDS = 900; // 15 minutes

// Lightweight in-memory sliding-window rate limiter (no external dependency)
function createRateLimiter(windowMs: number, maxRequests: number, errorMessage: string) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: errorMessage });
      return;
    }
    recent.push(now);
    hits.set(ip, recent);
    // Periodic cleanup to avoid unbounded memory growth
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (v.every((t) => now - t >= windowMs)) hits.delete(k);
      }
    }
    next();
  };
}

const authLimiter = createRateLimiter(60_000, 20, "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
const faucetLimiter = createRateLimiter(
  Math.max(60_000, FAUCET_COOLDOWN_SECONDS * 1000),
  5,
  "동일 네트워크에서 무료 충전 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요."
);
const withdrawLimiter = createRateLimiter(
  60_000,
  5,
  "출금 요청이 너무 빈번합니다. 1분 후 다시 시도해 주세요."
);

const TIER_TOLERANCE = [20, 8, 2];
const TIER_WEIGHT = [1, 3, 10];

const claimSignerAccount =
  CLAIM_SIGNER_PRIVATE_KEY && /^0x[a-fA-F0-9]{64}$/.test(CLAIM_SIGNER_PRIVATE_KEY)
    ? privateKeyToAccount(CLAIM_SIGNER_PRIVATE_KEY as `0x${string}`)
    : null;

const publicClient = createPublicClient({
  chain: CHAIN_ID === 8453 ? base : baseSepolia,
  transport: http(RPC_URL),
});

const usedNoncesAbi = [
  {
    type: "function",
    name: "usedNonces",
    stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

interface AuthedRequest extends Request {
  walletAddress?: string;
}

interface RoundRow {
  round_id: number;
  start_time: number;
  end_time: number;
  total_pool: number;
  rolled_in: number;
  total_participants: number;
  total_winning_weight: number;
  winning_number: number;
  resolved: number;
  rolled_over: number;
  resolver: string;
}

interface UserRow {
  wallet_address: string;
  db_balance: number;
  last_faucet_at: number;
  current_streak: number;
  best_streak: number;
  last_played_round: number;
  total_wins: number;
  auth_nonce: string | null;
}

interface EntryRow {
  id: number;
  round_id: number;
  wallet_address: string;
  guess: number;
  tier: number;
  claimed: number;
  created_at: number;
}

interface WithdrawalRow {
  nonce: number;
  wallet_address: string;
  amount: number;
  amount_wei: string;
  deadline: number;
  signature: string;
  status: string;
  tx_hash: string;
  created_at: number;
}

function circularDistance(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return diff <= 50 ? diff : 100 - diff;
}

function buildLoginMessage(address: string, nonce: string): string {
  return `RandomFi Sign-In (Gas-Free)\nAddress: ${address}\nNonce: ${nonce}`;
}

async function start() {
  const database = new RandomfiDatabase(DB_PATH);
  await database.init(ROUND_DURATION_SECONDS);

  const app = express();
  app.set("trust proxy", 1);
  app.use(
    cors({
      origin: CORS_ORIGIN === "*" ? true : CORS_ORIGIN.split(",").map((s) => s.trim()),
      credentials: false,
    })
  );
  app.use(express.json({ limit: "16kb" }));

  function ensureUser(wallet: string): UserRow {
    const normalized = getAddress(wallet);
    let user = database.queryOne<UserRow>("SELECT * FROM users WHERE wallet_address = ?", [
      normalized,
    ]);
    if (!user) {
      const now = Math.floor(Date.now() / 1000);
      database.run("INSERT INTO users (wallet_address, created_at) VALUES (?, ?)", [
        normalized,
        now,
      ]);
      database.persist();
      user = database.queryOne<UserRow>("SELECT * FROM users WHERE wallet_address = ?", [
        normalized,
      ])!;
    }
    return user;
  }

  function getCurrentRound(): RoundRow {
    const r = database.queryOne<RoundRow>(
      "SELECT * FROM rounds ORDER BY round_id DESC LIMIT 1"
    );
    if (!r) throw new Error("No active round found");
    return r;
  }

  function getRoundBuckets(roundId: number): number[] {
    const buckets = Array(10).fill(0);
    const rows = database.queryAll<{ guess: number }>(
      "SELECT guess FROM entries WHERE round_id = ?",
      [roundId]
    );
    for (const row of rows) {
      const idx = Math.min(9, Math.max(0, Math.floor(Number(row.guess) / 10)));
      buckets[idx] += 1;
    }
    return buckets;
  }

  function resolveRoundInternal(roundId: number, resolverAddress: string): RoundRow {
    const r = database.queryOne<RoundRow>("SELECT * FROM rounds WHERE round_id = ?", [roundId]);
    if (!r) throw new Error("Round not found");
    if (r.resolved) return r;

    const winNum = crypto.randomInt(0, 100);
    const entries = database.queryAll<EntryRow>("SELECT * FROM entries WHERE round_id = ?", [
      roundId,
    ]);

    let winningWeight = 0;
    for (const e of entries) {
      const dist = circularDistance(Number(e.guess), winNum);
      const tol = TIER_TOLERANCE[Number(e.tier)] ?? 20;
      if (dist <= tol) {
        winningWeight += TIER_WEIGHT[Number(e.tier)] ?? 1;
      }
    }

    const rolledOver = winningWeight === 0 && Number(r.total_pool) > 0 ? 1 : 0;
    const rolloverAmount = rolledOver ? Number(r.total_pool) : 0;

    database.run(
      `UPDATE rounds
       SET winning_number = ?, total_winning_weight = ?, resolved = 1, rolled_over = ?, resolver = ?
       WHERE round_id = ?`,
      [winNum, winningWeight, rolledOver, resolverAddress, roundId]
    );

    // Open next round immediately if this was the latest round
    const latest = getCurrentRound();
    if (latest.round_id === roundId) {
      const now = Math.floor(Date.now() / 1000);
      database.run(
        `INSERT INTO rounds (start_time, end_time, total_pool, rolled_in) VALUES (?, ?, ?, ?)`,
        [now, now + ROUND_DURATION_SECONDS, rolloverAmount, rolloverAmount]
      );
    }

    database.persist();
    return database.queryOne<RoundRow>("SELECT * FROM rounds WHERE round_id = ?", [roundId])!;
  }

  function formatRound(r: RoundRow) {
    return {
      roundId: Number(r.round_id),
      startTime: Number(r.start_time),
      endTime: Number(r.end_time),
      totalPoolRfi: Number(r.total_pool),
      rolledInRfi: Number(r.rolled_in),
      totalParticipants: Number(r.total_participants),
      totalWinningWeight: Number(r.total_winning_weight),
      winningNumber: Number(r.winning_number),
      resolved: Boolean(r.resolved),
      rolledOver: Boolean(r.rolled_over),
      resolver: r.resolver,
      buckets: getRoundBuckets(Number(r.round_id)),
    };
  }

  function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith("Bearer ")) {
      try {
        const decoded = jwt.verify(auth.slice(7), JWT_SECRET) as { address?: string };
        if (decoded.address && isAddress(decoded.address)) {
          req.walletAddress = getAddress(decoded.address);
        }
      } catch {
        // invalid/expired token -> treat as anonymous
      }
    }
    next();
  }

  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    optionalAuth(req, res, () => {
      if (!req.walletAddress) {
        res.status(401).json({ error: "지갑 서명 로그인이 필요합니다." });
        return;
      }
      next();
    });
  }

  // ---- Routes ----

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      chainId: CHAIN_ID,
      tokenAddress: TOKEN_ADDRESS || null,
      claimSignerAddress: claimSignerAccount?.address || null,
      onchainWithdrawEnabled: Boolean(TOKEN_ADDRESS && claimSignerAccount),
      minWithdrawRfi: MIN_WITHDRAW_RFI,
      entryFeeRfi: ENTRY_FEE_RFI,
      faucetAmountRfi: FAUCET_AMOUNT_RFI,
    });
  });

  app.get("/api/auth/nonce", authLimiter, (req, res) => {
    const rawAddr = String(req.query.address || "");
    if (!isAddress(rawAddr)) {
      res.status(400).json({ error: "유효한 지갑 주소가 아닙니다." });
      return;
    }
    const address = getAddress(rawAddr);
    ensureUser(address);
    const nonce = crypto.randomBytes(16).toString("hex");
    database.run("UPDATE users SET auth_nonce = ? WHERE wallet_address = ?", [nonce, address]);
    database.persist();

    res.json({
      address,
      nonce,
      message: buildLoginMessage(address, nonce),
    });
  });

  app.post("/api/auth/verify", authLimiter, async (req, res) => {
    try {
      const { address: rawAddr, signature } = req.body as {
        address?: string;
        signature?: string;
      };
      if (!rawAddr || !signature || !isAddress(rawAddr)) {
        res.status(400).json({ error: "지갑 주소와 서명이 필요합니다." });
        return;
      }
      const address = getAddress(rawAddr);
      const user = ensureUser(address);
      if (!user.auth_nonce) {
        res.status(400).json({ error: "로그인 Nonce가 만료되었습니다. 다시 시도해 주세요." });
        return;
      }

      const message = buildLoginMessage(address, user.auth_nonce);
      // Supports both standard EOA (MetaMask) and ERC-1271 / ERC-6492 Smart Wallets (Coinbase Smart Wallet)
      const valid = await publicClient.verifyMessage({
        address,
        message,
        signature: signature as `0x${string}`,
      });
      if (!valid) {
        res.status(401).json({ error: "지갑 서명 검증에 실패했습니다." });
        return;
      }

      // Rotate nonce after successful login
      database.run("UPDATE users SET auth_nonce = NULL WHERE wallet_address = ?", [address]);
      database.persist();

      const token = jwt.sign({ address }, JWT_SECRET, { expiresIn: "7d" });
      res.json({ token, address });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "로그인 처리 오류" });
    }
  });

  app.get("/api/state", optionalAuth, (req: AuthedRequest, res) => {
    const current = getCurrentRound();
    const prev =
      current.round_id > 1
        ? database.queryOne<RoundRow>("SELECT * FROM rounds WHERE round_id = ?", [
            current.round_id - 1,
          ])
        : null;

    const activityRows = database.queryAll<EntryRow>(
      "SELECT * FROM entries ORDER BY id DESC LIMIT 10"
    );

    const activity = activityRows.map((row) => ({
      id: `entry-${row.id}`,
      player: row.wallet_address,
      guess: Number(row.guess),
      tier: Number(row.tier),
      roundId: Number(row.round_id),
      txHash: `db-round-${row.round_id}-entry-${row.id}`,
      timestamp: Number(row.created_at),
    }));

    let userState = null;
    if (req.walletAddress) {
      const u = ensureUser(req.walletAddress);
      const curEntry = database.queryOne<EntryRow>(
        "SELECT * FROM entries WHERE round_id = ? AND wallet_address = ?",
        [current.round_id, req.walletAddress]
      );
      const prevEntry = prev
        ? database.queryOne<EntryRow>(
            "SELECT * FROM entries WHERE round_id = ? AND wallet_address = ?",
            [prev.round_id, req.walletAddress]
          )
        : null;

      let prevRewardRfi = 0;
      if (prev && prev.resolved && prevEntry && !prevEntry.claimed && prev.total_winning_weight > 0) {
        const dist = circularDistance(Number(prevEntry.guess), Number(prev.winning_number));
        const tol = TIER_TOLERANCE[Number(prevEntry.tier)] ?? 20;
        if (dist <= tol) {
          const weight = TIER_WEIGHT[Number(prevEntry.tier)] ?? 1;
          prevRewardRfi = Number(
            ((Number(prev.total_pool) * weight) / Number(prev.total_winning_weight)).toFixed(4)
          );
        }
      }

      const withdrawals = database.queryAll<WithdrawalRow>(
        "SELECT * FROM withdrawals WHERE wallet_address = ? ORDER BY nonce DESC LIMIT 10",
        [req.walletAddress]
      );

      userState = {
        address: u.wallet_address,
        dbBalance: Number(u.db_balance),
        nextFaucetTime: u.last_faucet_at > 0 ? Number(u.last_faucet_at) + FAUCET_COOLDOWN_SECONDS : 0,
        currentStreak: Number(u.current_streak),
        bestStreak: Number(u.best_streak),
        totalWins: Number(u.total_wins),
        currentEntry: curEntry
          ? {
              guess: Number(curEntry.guess),
              tier: Number(curEntry.tier),
              claimed: Boolean(curEntry.claimed),
              exists: true,
            }
          : null,
        previousEntry: prevEntry
          ? {
              guess: Number(prevEntry.guess),
              tier: Number(prevEntry.tier),
              claimed: Boolean(prevEntry.claimed),
              exists: true,
            }
          : null,
        previousRewardRfi: prevRewardRfi,
        withdrawals: withdrawals.map((w) => ({
          nonce: Number(w.nonce),
          amount: Number(w.amount),
          amountWei: w.amount_wei,
          deadline: Number(w.deadline),
          signature: w.signature,
          status: w.status,
          txHash: w.tx_hash,
          createdAt: Number(w.created_at),
        })),
      };
    }

    res.json({
      config: {
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS || null,
        onchainWithdrawEnabled: Boolean(TOKEN_ADDRESS && claimSignerAccount),
        entryFeeRfi: ENTRY_FEE_RFI,
        faucetAmountRfi: FAUCET_AMOUNT_RFI,
        minWithdrawRfi: MIN_WITHDRAW_RFI,
      },
      currentRound: formatRound(current),
      previousRound: prev ? formatRound(prev) : null,
      activity,
      user: userState,
    });
  });

  app.post("/api/faucet", faucetLimiter, requireAuth, (req: AuthedRequest, res) => {
    const address = req.walletAddress!;
    const user = ensureUser(address);
    const now = Math.floor(Date.now() / 1000);
    const nextTime = user.last_faucet_at > 0 ? Number(user.last_faucet_at) + FAUCET_COOLDOWN_SECONDS : 0;

    if (now < nextTime) {
      res.status(400).json({ error: "아직 다음 무료 RFI 수령 시간이 되지 않았습니다.", nextTime });
      return;
    }

    const newBalance = Number((Number(user.db_balance) + FAUCET_AMOUNT_RFI).toFixed(4));
    database.run(
      "UPDATE users SET db_balance = ?, last_faucet_at = ? WHERE wallet_address = ?",
      [newBalance, now, address]
    );
    database.persist();

    res.json({
      ok: true,
      amount: FAUCET_AMOUNT_RFI,
      dbBalance: newBalance,
      nextFaucetTime: now + FAUCET_COOLDOWN_SECONDS,
    });
  });

  app.post("/api/enter", requireAuth, (req: AuthedRequest, res) => {
    const address = req.walletAddress!;
    const { guess, tier } = req.body as { guess?: number; tier?: number };

    if (
      typeof guess !== "number" ||
      !Number.isInteger(guess) ||
      guess < 0 ||
      guess > 99 ||
      typeof tier !== "number" ||
      ![0, 1, 2].includes(tier)
    ) {
      res.status(400).json({ error: "유효한 숫자(0~99)와 티어를 선택해 주세요." });
      return;
    }

    const now = Math.floor(Date.now() / 1000);
    let current = getCurrentRound();
    if (now >= current.end_time && !current.resolved) {
      resolveRoundInternal(current.round_id, address);
      current = getCurrentRound();
    }

    const existing = database.queryOne<EntryRow>(
      "SELECT * FROM entries WHERE round_id = ? AND wallet_address = ?",
      [current.round_id, address]
    );
    if (existing) {
      res.status(400).json({ error: "이미 이번 라운드에 참여하셨습니다." });
      return;
    }

    const user = ensureUser(address);
    if (Number(user.db_balance) < ENTRY_FEE_RFI) {
      res.status(400).json({
        error: `Randomfi DB 잔액이 부족합니다. 상단에서 무료 +${FAUCET_AMOUNT_RFI} RFI를 먼저 받아보세요!`,
      });
      return;
    }

    const newBalance = Number((Number(user.db_balance) - ENTRY_FEE_RFI).toFixed(4));
    const nextStreak =
      Number(user.last_played_round) > 0 && Number(user.last_played_round) + 1 === current.round_id
        ? Number(user.current_streak) + 1
        : 1;
    const bestStreak = Math.max(Number(user.best_streak), nextStreak);

    database.run(
      `UPDATE users SET db_balance = ?, current_streak = ?, best_streak = ?, last_played_round = ?
       WHERE wallet_address = ?`,
      [newBalance, nextStreak, bestStreak, current.round_id, address]
    );

    database.run(
      `INSERT INTO entries (round_id, wallet_address, guess, tier, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [current.round_id, address, guess, tier, now]
    );

    database.run(
      `UPDATE rounds SET total_pool = total_pool + ?, total_participants = total_participants + 1
       WHERE round_id = ?`,
      [ENTRY_FEE_RFI, current.round_id]
    );

    database.persist();

    res.json({
      ok: true,
      roundId: current.round_id,
      guess,
      tier,
      dbBalance: newBalance,
      currentStreak: nextStreak,
    });
  });

  app.post("/api/resolve", optionalAuth, (req: AuthedRequest, res) => {
    const current = getCurrentRound();
    const now = Math.floor(Date.now() / 1000);
    if (current.resolved) {
      res.status(400).json({ error: "이미 정산된 라운드입니다." });
      return;
    }
    if (now < current.end_time) {
      res.status(400).json({ error: "아직 라운드 마감 시간이 지나지 않았습니다." });
      return;
    }

    const resolved = resolveRoundInternal(current.round_id, req.walletAddress || "permissionless");
    res.json({ ok: true, resolvedRound: formatRound(resolved) });
  });

  app.get("/api/rounds/history", optionalAuth, (req: AuthedRequest, res) => {
    const rawLimit = Number(req.query.limit || "30");
    const limit = Math.min(100, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 30));

    const rows = database.queryAll<RoundRow>(
      "SELECT * FROM rounds WHERE resolved = 1 ORDER BY round_id DESC LIMIT ?",
      [limit]
    );

    const history = rows.map((r) => {
      let userEntry = null;
      let isHit = false;
      let rewardRfi = 0;

      if (req.walletAddress) {
        const e = database.queryOne<EntryRow>(
          "SELECT * FROM entries WHERE round_id = ? AND wallet_address = ?",
          [r.round_id, req.walletAddress]
        );
        if (e) {
          const dist = circularDistance(Number(e.guess), Number(r.winning_number));
          const tol = TIER_TOLERANCE[Number(e.tier)] ?? 20;
          isHit = dist <= tol && Number(r.total_winning_weight) > 0;
          if (isHit) {
            const weight = TIER_WEIGHT[Number(e.tier)] ?? 1;
            rewardRfi = Number(
              ((Number(r.total_pool) * weight) / Number(r.total_winning_weight)).toFixed(4)
            );
          }
          userEntry = {
            guess: Number(e.guess),
            tier: Number(e.tier),
            claimed: Boolean(e.claimed),
            dist,
            isHit,
            rewardRfi,
          };
        }
      }

      return {
        roundId: Number(r.round_id),
        startTime: Number(r.start_time),
        endTime: Number(r.end_time),
        totalPoolRfi: Number(r.total_pool),
        rolledInRfi: Number(r.rolled_in),
        totalParticipants: Number(r.total_participants),
        winningNumber: Number(r.winning_number),
        rolledOver: Boolean(r.rolled_over),
        userEntry,
      };
    });

    res.json({ ok: true, rounds: history });
  });

  app.post("/api/claim-reward", requireAuth, (req: AuthedRequest, res) => {
    const address = req.walletAddress!;
    const current = getCurrentRound();
    const targetRoundId = Number(req.body?.roundId || current.round_id - 1);

    if (targetRoundId < 1) {
      res.status(400).json({ error: "수령할 이전 라운드가 없습니다." });
      return;
    }

    const r = database.queryOne<RoundRow>("SELECT * FROM rounds WHERE round_id = ?", [
      targetRoundId,
    ]);
    if (!r || !r.resolved) {
      res.status(400).json({ error: "아직 정산되지 않은 라운드입니다." });
      return;
    }

    const e = database.queryOne<EntryRow>(
      "SELECT * FROM entries WHERE round_id = ? AND wallet_address = ?",
      [targetRoundId, address]
    );
    if (!e) {
      res.status(400).json({ error: "해당 라운드 참여 기록이 없습니다." });
      return;
    }
    if (e.claimed) {
      res.status(400).json({ error: "이미 보상을 수령하셨습니다." });
      return;
    }

    const dist = circularDistance(Number(e.guess), Number(r.winning_number));
    const tol = TIER_TOLERANCE[Number(e.tier)] ?? 20;
    if (dist > tol || Number(r.total_winning_weight) === 0) {
      res.status(400).json({ error: "당첨 대상이 아닙니다." });
      return;
    }

    const weight = TIER_WEIGHT[Number(e.tier)] ?? 1;
    const reward = Number(
      ((Number(r.total_pool) * weight) / Number(r.total_winning_weight)).toFixed(4)
    );

    const user = ensureUser(address);
    const newBalance = Number((Number(user.db_balance) + reward).toFixed(4));

    database.run("UPDATE entries SET claimed = 1 WHERE id = ?", [e.id]);
    database.run(
      "UPDATE users SET db_balance = ?, total_wins = total_wins + 1 WHERE wallet_address = ?",
      [newBalance, address]
    );
    database.persist();

    res.json({ ok: true, roundId: targetRoundId, reward, dbBalance: newBalance });
  });

  // ---- Hybrid EIP-712 On-Chain Withdrawal Endpoints ----

  app.post("/api/withdraw/request", withdrawLimiter, requireAuth, async (req: AuthedRequest, res) => {
    let deductedAddress: string | null = null;
    let deductedAmount = 0;
    let insertedNonce = 0;

    try {
      if (!TOKEN_ADDRESS || !isAddress(TOKEN_ADDRESS) || !claimSignerAccount) {
        res.status(503).json({
          error:
            "온체인 RFI 토큰 컨트랙트가 아직 연결되지 않았습니다. Base Sepolia 배포 후 즉시 활성화됩니다.",
        });
        return;
      }

      const address = req.walletAddress!;
      const amount = Number(req.body?.amount);
      if (!Number.isFinite(amount) || amount < MIN_WITHDRAW_RFI) {
        res.status(400).json({
          error: `최소 출금 수량은 ${MIN_WITHDRAW_RFI} RFI입니다.`,
        });
        return;
      }
      if (amount > MAX_WITHDRAW_RFI) {
        res.status(400).json({
          error: `1회 최대 출금 한도는 ${MAX_WITHDRAW_RFI} RFI입니다.`,
        });
        return;
      }

      const roundedAmount = Math.floor(amount * 100) / 100;
      const user = ensureUser(address);
      if (Number(user.db_balance) < roundedAmount) {
        res.status(400).json({ error: "Randomfi DB 잔액이 부족합니다." });
        return;
      }

      const now = Math.floor(Date.now() / 1000);
      const deadline = now + VOUCHER_TTL_SECONDS;
      const amountWei = parseUnits(String(roundedAmount), 18);

      // Deduct from DB balance and insert withdrawal row to obtain unique monotonic nonce
      const newBalance = Number((Number(user.db_balance) - roundedAmount).toFixed(4));
      database.run("UPDATE users SET db_balance = ? WHERE wallet_address = ?", [
        newBalance,
        address,
      ]);
      database.run(
        `INSERT INTO withdrawals (wallet_address, amount, amount_wei, deadline, signature, status, created_at)
         VALUES (?, ?, ?, ?, '', 'PENDING', ?)`,
        [address, roundedAmount, amountWei.toString(), deadline, now]
      );
      const nonce = database.lastInsertRowId();
      deductedAddress = address;
      deductedAmount = roundedAmount;
      insertedNonce = nonce;

      // Sign EIP-712 Claim voucher matching RandomfiToken.sol
      const signature = await claimSignerAccount.signTypedData({
        domain: {
          name: "RandomfiToken",
          version: "1",
          chainId: CHAIN_ID,
          verifyingContract: getAddress(TOKEN_ADDRESS),
        },
        types: {
          Claim: [
            { name: "recipient", type: "address" },
            { name: "amount", type: "uint256" },
            { name: "nonce", type: "uint256" },
            { name: "deadline", type: "uint256" },
          ],
        },
        primaryType: "Claim",
        message: {
          recipient: address,
          amount: amountWei,
          nonce: BigInt(nonce),
          deadline: BigInt(deadline),
        },
      });

      database.run("UPDATE withdrawals SET signature = ? WHERE nonce = ?", [signature, nonce]);
      database.persist();

      res.json({
        ok: true,
        voucher: {
          nonce,
          amount: roundedAmount,
          amountWei: amountWei.toString(),
          deadline,
          signature,
          tokenAddress: getAddress(TOKEN_ADDRESS),
          chainId: CHAIN_ID,
        },
        dbBalance: newBalance,
      });
    } catch (err) {
      // Roll back DB balance immediately if voucher signing failed before response
      if (deductedAddress && deductedAmount > 0) {
        try {
          const u = ensureUser(deductedAddress);
          const restored = Number((Number(u.db_balance) + deductedAmount).toFixed(4));
          database.run("UPDATE users SET db_balance = ? WHERE wallet_address = ?", [
            restored,
            deductedAddress,
          ]);
          if (insertedNonce > 0) {
            database.run("UPDATE withdrawals SET status = 'FAILED' WHERE nonce = ?", [
              insertedNonce,
            ]);
          }
          database.persist();
        } catch {
          // ignore secondary rollback error
        }
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : "출금 바우처 생성에 실패했습니다.",
      });
    }
  });

  app.post("/api/withdraw/confirm", requireAuth, (req: AuthedRequest, res) => {
    const address = req.walletAddress!;
    const nonce = Number(req.body?.nonce);
    const txHash = String(req.body?.txHash || "");

    const w = database.queryOne<WithdrawalRow>(
      "SELECT * FROM withdrawals WHERE nonce = ? AND wallet_address = ?",
      [nonce, address]
    );
    if (!w) {
      res.status(404).json({ error: "출금 내역을 찾을 수 없습니다." });
      return;
    }

    database.run("UPDATE withdrawals SET status = 'CONFIRMED', tx_hash = ? WHERE nonce = ?", [
      txHash,
      nonce,
    ]);
    database.persist();

    res.json({ ok: true });
  });

  app.post("/api/withdraw/refund", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const address = req.walletAddress!;
      const nonce = Number(req.body?.nonce);

      const w = database.queryOne<WithdrawalRow>(
        "SELECT * FROM withdrawals WHERE nonce = ? AND wallet_address = ?",
        [nonce, address]
      );
      if (!w || w.status !== "PENDING") {
        res.status(400).json({ error: "환불 가능한 대기 중 출금 내역이 아닙니다." });
        return;
      }

      const now = Math.floor(Date.now() / 1000);
      if (now <= Number(w.deadline)) {
        res.status(400).json({
          error: "바우처 유효시간(15분)이 지난 뒤 온체인 미사용 확인 후 DB로 복구할 수 있습니다.",
        });
        return;
      }

      // Verify on-chain that this nonce was NOT claimed before refunding DB balance
      if (TOKEN_ADDRESS && isAddress(TOKEN_ADDRESS)) {
        const used = await publicClient.readContract({
          address: getAddress(TOKEN_ADDRESS),
          abi: usedNoncesAbi,
          functionName: "usedNonces",
          args: [BigInt(nonce)],
        });
        if (used) {
          database.run("UPDATE withdrawals SET status = 'CONFIRMED' WHERE nonce = ?", [nonce]);
          database.persist();
          res.status(400).json({ error: "이미 온체인에서 수령 완료된 출금입니다." });
          return;
        }
      }

      const user = ensureUser(address);
      const restoredBalance = Number((Number(user.db_balance) + Number(w.amount)).toFixed(4));
      database.run("UPDATE users SET db_balance = ? WHERE wallet_address = ?", [
        restoredBalance,
        address,
      ]);
      database.run("UPDATE withdrawals SET status = 'EXPIRED_REFUNDED' WHERE nonce = ?", [nonce]);
      database.persist();

      res.json({ ok: true, dbBalance: restoredBalance });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "DB 잔액 복구 확인 중 오류가 발생했습니다.",
      });
    }
  });

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Randomfi Hybrid API listening on http://127.0.0.1:${PORT}`);
    console.log(`  DB Path: ${DB_PATH}`);
    console.log(`  Chain ID: ${CHAIN_ID}`);
    console.log(`  Token Address: ${TOKEN_ADDRESS || "(not yet configured)"}`);
    console.log(`  Claim Signer: ${claimSignerAccount?.address || "(not yet configured)"}`);
  });
}

start().catch((err) => {
  console.error("Failed to start Randomfi Hybrid API:", err);
  process.exit(1);
});
