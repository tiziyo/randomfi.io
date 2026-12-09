import { useCallback, useEffect, useMemo, useState } from "react";
import { formatEther, parseEther } from "viem";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { randomfiAbi } from "../abi/randomfiAbi";
import { CONTRACT_ADDRESS, IS_LIVE_CONTRACT, targetChain } from "../config/wagmi";
import {
  ActivityItem,
  PlayerEntryView,
  RoundView,
  TIERS,
  TierId,
  getCircularDistance,
} from "../types/game";

const SANDBOX_STORAGE_KEY = "randomfi_sandbox_state_v1";

interface SandboxState {
  currentRoundId: number;
  entryFeeEth: number;
  rounds: Record<number, RoundView>;
  entries: Record<number, PlayerEntryView>;
  currentStreak: number;
  bestStreak: number;
  totalWins: number;
  activity: ActivityItem[];
}

function createInitialSandboxState(): SandboxState {
  const now = Math.floor(Date.now() / 1000);
  const yesterdayRound: RoundView = {
    roundId: 11,
    startTime: now - 86400,
    endTime: now - 3600,
    totalPoolEth: 0.0184,
    rolledInEth: 0.0042,
    totalParticipants: 142,
    totalWinningWeight: 54,
    winningNumber: 67,
    resolved: true,
    rolledOver: false,
    resolver: "0x71C9...49A2",
    buckets: [12, 16, 9, 14, 18, 11, 22, 15, 13, 12],
  };

  const todayRound: RoundView = {
    roundId: 12,
    startTime: now - 3600,
    endTime: now + 82800,
    totalPoolEth: 0.0128,
    rolledInEth: 0.0035,
    totalParticipants: 93,
    totalWinningWeight: 0,
    winningNumber: 0,
    resolved: false,
    rolledOver: false,
    resolver: "0x0000000000000000000000000000000000000000",
    buckets: [8, 11, 7, 15, 6, 13, 9, 14, 5, 5],
  };

  return {
    currentRoundId: 12,
    entryFeeEth: 0.0001,
    rounds: {
      11: yesterdayRound,
      12: todayRound,
    },
    entries: {
      // Pre-populated winning entry from yesterday so users immediately experience Reveal & Claim
      11: {
        guess: 65,
        tier: 2, // Wild (±2) -> 65 vs 67 is a HIT!
        claimed: false,
        exists: true,
      },
    },
    currentStreak: 3,
    bestStreak: 5,
    totalWins: 2,
    activity: [
      {
        id: "act-1",
        player: "0x8a4F...21cE",
        guess: 74,
        tier: 2,
        roundId: 12,
        txHash: "0x9f2a8c4e1b7d3056a2c4f8e1b7d3056a2c4f8e1b7d3056a2c4f8e1b7d3056a11",
        timestamp: now - 140,
      },
      {
        id: "act-2",
        player: "0x3c12...9b04",
        guess: 38,
        tier: 0,
        roundId: 12,
        txHash: "0x4b1d7e2a9c5f3056a2c4f8e1b7d3056a2c4f8e1b7d3056a2c4f8e1b7d3056b22",
        timestamp: now - 420,
      },
      {
        id: "act-3",
        player: "0xd901...77eA",
        guess: 19,
        tier: 1,
        roundId: 12,
        txHash: "0x7c8e1f3b2a4d3056a2c4f8e1b7d3056a2c4f8e1b7d3056a2c4f8e1b7d3056c33",
        timestamp: now - 890,
      },
    ],
  };
}

function loadSandboxState(): SandboxState {
  try {
    const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) return createInitialSandboxState();
    const parsed = JSON.parse(raw) as SandboxState;
    if (!parsed || !parsed.rounds || !parsed.currentRoundId) {
      return createInitialSandboxState();
    }
    return parsed;
  } catch {
    return createInitialSandboxState();
  }
}

function randomHexHash(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return (
    "0x" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function useRandomfiGame() {
  const { address, isConnected, chain } = useAccount();
  const { connect, connectors, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  const [sandbox, setSandbox] = useState<SandboxState>(() => loadSandboxState());
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!IS_LIVE_CONTRACT) {
      try {
        localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(sandbox));
      } catch {
        // ignore quota errors
      }
    }
  }, [sandbox]);

  const contractAddr = IS_LIVE_CONTRACT ? (CONTRACT_ADDRESS as `0x${string}`) : undefined;

  // ---- Live On-Chain Reads (only active when VITE_CONTRACT_ADDRESS is configured) ----
  const { data: liveRoundId, refetch: refetchRoundId } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "currentRoundId",
    query: { enabled: IS_LIVE_CONTRACT, refetchInterval: 10000 },
  });

  const { data: liveEntryFee } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "entryFee",
    query: { enabled: IS_LIVE_CONTRACT },
  });

  const activeRoundBigInt = liveRoundId ?? 1n;
  const prevRoundBigInt = activeRoundBigInt > 1n ? activeRoundBigInt - 1n : 0n;

  const { data: liveCurrentRound, refetch: refetchCurrentRound } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "rounds",
    args: [activeRoundBigInt],
    query: { enabled: IS_LIVE_CONTRACT && liveRoundId !== undefined, refetchInterval: 10000 },
  });

  const { data: liveCurrentBuckets, refetch: refetchBuckets } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "getRoundBuckets",
    args: [activeRoundBigInt],
    query: { enabled: IS_LIVE_CONTRACT && liveRoundId !== undefined, refetchInterval: 10000 },
  });

  const { data: liveCurrentEntry, refetch: refetchCurrentEntry } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "getPlayerEntry",
    args: [activeRoundBigInt, address!],
    query: { enabled: IS_LIVE_CONTRACT && !!address && liveRoundId !== undefined },
  });

  const { data: livePrevRound, refetch: refetchPrevRound } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "rounds",
    args: [prevRoundBigInt],
    query: { enabled: IS_LIVE_CONTRACT && prevRoundBigInt > 0n },
  });

  const { data: livePrevEntry, refetch: refetchPrevEntry } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "getPlayerEntry",
    args: [prevRoundBigInt, address!],
    query: { enabled: IS_LIVE_CONTRACT && !!address && prevRoundBigInt > 0n },
  });

  const { data: livePrevReward, refetch: refetchPrevReward } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "previewReward",
    args: [prevRoundBigInt, address!],
    query: { enabled: IS_LIVE_CONTRACT && !!address && prevRoundBigInt > 0n },
  });

  const { data: liveStreak, refetch: refetchStreak } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "currentStreak",
    args: [address!],
    query: { enabled: IS_LIVE_CONTRACT && !!address },
  });

  const { data: liveBestStreak } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "bestStreak",
    args: [address!],
    query: { enabled: IS_LIVE_CONTRACT && !!address },
  });

  const { data: liveTotalWins } = useReadContract({
    address: contractAddr,
    abi: randomfiAbi,
    functionName: "totalWins",
    args: [address!],
    query: { enabled: IS_LIVE_CONTRACT && !!address },
  });

  const { writeContractAsync, data: txHash, isPending: isSigning } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  const refetchAll = useCallback(() => {
    void refetchRoundId();
    void refetchCurrentRound();
    void refetchBuckets();
    void refetchCurrentEntry();
    void refetchPrevRound();
    void refetchPrevEntry();
    void refetchPrevReward();
    void refetchStreak();
  }, [
    refetchRoundId,
    refetchCurrentRound,
    refetchBuckets,
    refetchCurrentEntry,
    refetchPrevRound,
    refetchPrevEntry,
    refetchPrevReward,
    refetchStreak,
  ]);

  useEffect(() => {
    if (isConfirmed && txHash) {
      setLastTxHash(txHash);
      setStatusMessage("Base 블록에 영구 기록되었습니다!");
      refetchAll();
    }
  }, [isConfirmed, txHash, refetchAll]);

  // ---- Normalized State (Live vs Sandbox) ----
  const currentRound: RoundView = useMemo(() => {
    if (!IS_LIVE_CONTRACT) {
      return sandbox.rounds[sandbox.currentRoundId];
    }
    if (!liveCurrentRound) {
      const now = Math.floor(Date.now() / 1000);
      return {
        roundId: Number(activeRoundBigInt),
        startTime: now,
        endTime: now + 600,
        totalPoolEth: 0,
        rolledInEth: 0,
        totalParticipants: 0,
        totalWinningWeight: 0,
        winningNumber: 0,
        resolved: false,
        rolledOver: false,
        resolver: "0x0000000000000000000000000000000000000000",
        buckets: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      };
    }
    return {
      roundId: Number(activeRoundBigInt),
      startTime: Number(liveCurrentRound[0]),
      endTime: Number(liveCurrentRound[1]),
      totalPoolEth: Number(formatEther(liveCurrentRound[2])),
      rolledInEth: Number(formatEther(liveCurrentRound[3])),
      totalParticipants: Number(liveCurrentRound[4]),
      totalWinningWeight: Number(liveCurrentRound[5]),
      resolver: liveCurrentRound[6],
      winningNumber: Number(liveCurrentRound[7]),
      resolved: liveCurrentRound[8],
      rolledOver: liveCurrentRound[9],
      buckets: liveCurrentBuckets ? liveCurrentBuckets.map((n) => Number(n)) : Array(10).fill(0),
    };
  }, [sandbox, liveCurrentRound, liveCurrentBuckets, activeRoundBigInt]);

  const previousRound: RoundView | null = useMemo(() => {
    if (!IS_LIVE_CONTRACT) {
      return sandbox.rounds[sandbox.currentRoundId - 1] ?? null;
    }
    if (!livePrevRound || prevRoundBigInt === 0n) return null;
    return {
      roundId: Number(prevRoundBigInt),
      startTime: Number(livePrevRound[0]),
      endTime: Number(livePrevRound[1]),
      totalPoolEth: Number(formatEther(livePrevRound[2])),
      rolledInEth: Number(formatEther(livePrevRound[3])),
      totalParticipants: Number(livePrevRound[4]),
      totalWinningWeight: Number(livePrevRound[5]),
      resolver: livePrevRound[6],
      winningNumber: Number(livePrevRound[7]),
      resolved: livePrevRound[8],
      rolledOver: livePrevRound[9],
      buckets: Array(10).fill(0),
    };
  }, [sandbox, livePrevRound, prevRoundBigInt]);

  const currentEntry: PlayerEntryView | null = useMemo(() => {
    if (!IS_LIVE_CONTRACT) {
      return sandbox.entries[sandbox.currentRoundId] ?? null;
    }
    if (!liveCurrentEntry || !liveCurrentEntry.exists) return null;
    return {
      guess: Number(liveCurrentEntry.guess),
      tier: Number(liveCurrentEntry.tier) as TierId,
      claimed: liveCurrentEntry.claimed,
      exists: liveCurrentEntry.exists,
    };
  }, [sandbox, liveCurrentEntry]);

  const previousEntry: PlayerEntryView | null = useMemo(() => {
    if (!IS_LIVE_CONTRACT) {
      return sandbox.entries[sandbox.currentRoundId - 1] ?? null;
    }
    if (!livePrevEntry || !livePrevEntry.exists) return null;
    return {
      guess: Number(livePrevEntry.guess),
      tier: Number(livePrevEntry.tier) as TierId,
      claimed: livePrevEntry.claimed,
      exists: livePrevEntry.exists,
    };
  }, [sandbox, livePrevEntry]);

  const previousRewardEth = useMemo(() => {
    if (!previousRound || !previousEntry || !previousRound.resolved || previousEntry.claimed) {
      return 0;
    }
    if (IS_LIVE_CONTRACT) {
      return livePrevReward ? Number(formatEther(livePrevReward)) : 0;
    }
    const dist = getCircularDistance(previousEntry.guess, previousRound.winningNumber);
    const meta = TIERS[previousEntry.tier];
    if (dist > meta.tolerance || previousRound.totalWinningWeight === 0) return 0;
    return (previousRound.totalPoolEth * meta.weight) / previousRound.totalWinningWeight;
  }, [previousRound, previousEntry, livePrevReward]);

  const entryFeeEth = IS_LIVE_CONTRACT
    ? liveEntryFee
      ? Number(formatEther(liveEntryFee))
      : 0.0001
    : sandbox.entryFeeEth;

  const isWrongNetwork = IS_LIVE_CONTRACT && isConnected && chain?.id !== targetChain.id;

  // ---- Actions ----
  const handleConnect = useCallback(() => {
    setErrorMessage(null);
    const injectedConnector = connectors[0];
    if (!injectedConnector) {
      setErrorMessage("브라우저에 MetaMask 또는 Base 호환 지갑 확장이 필요합니다.");
      return;
    }
    connect({ connector: injectedConnector, chainId: targetChain.id });
  }, [connect, connectors]);

  const handleSwitchNetwork = useCallback(() => {
    switchChain({ chainId: targetChain.id });
  }, [switchChain]);

  const enterRound = useCallback(
    async (guess: number, tier: TierId) => {
      setErrorMessage(null);
      setStatusMessage(null);

      if (IS_LIVE_CONTRACT && contractAddr) {
        if (!isConnected) {
          handleConnect();
          return;
        }
        if (isWrongNetwork) {
          handleSwitchNetwork();
          return;
        }
        try {
          setStatusMessage("지갑에서 트랜잭션 서명을 확인해 주세요...");
          const value = liveEntryFee ?? parseEther(String(entryFeeEth));
          const hash = await writeContractAsync({
            address: contractAddr,
            abi: randomfiAbi,
            functionName: "enterRound",
            args: [guess, tier],
            value,
          });
          setLastTxHash(hash);
          setStatusMessage("Base 블록 확정 대기 중 (약 2초)...");
        } catch (err) {
          setStatusMessage(null);
          setErrorMessage(err instanceof Error ? err.message.split("\n")[0] : "트랜잭션이 취소되었습니다.");
        }
        return;
      }

      // Sandbox Mode: simulate realistic 1.2s Base L2 confirmation
      setSandboxBusy(true);
      setStatusMessage("Base L2 블록 기록 시뮬레이션 중...");
      await new Promise((r) => setTimeout(r, 1100));
      const fakeHash = randomHexHash();
      const playerAddr = address || "0xYou...Base";

      setSandbox((prev) => {
        const rid = prev.currentRoundId;
        const r = prev.rounds[rid];
        const nextBuckets = [...r.buckets];
        nextBuckets[Math.floor(guess / 10)] += 1;
        const nextStreak = prev.currentStreak + 1;

        return {
          ...prev,
          currentStreak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          rounds: {
            ...prev.rounds,
            [rid]: {
              ...r,
              totalPoolEth: Number((r.totalPoolEth + prev.entryFeeEth).toFixed(6)),
              totalParticipants: r.totalParticipants + 1,
              buckets: nextBuckets,
            },
          },
          entries: {
            ...prev.entries,
            [rid]: { guess, tier, claimed: false, exists: true },
          },
          activity: [
            {
              id: `act-${Date.now()}`,
              player: playerAddr,
              guess,
              tier,
              roundId: rid,
              txHash: fakeHash,
              timestamp: Math.floor(Date.now() / 1000),
            },
            ...prev.activity.slice(0, 9),
          ],
        };
      });

      setLastTxHash(fakeHash);
      setStatusMessage(`Round #${sandbox.currentRoundId} 선택(${guess}번 · ${TIERS[tier].name})이 기록되었습니다!`);
      setSandboxBusy(false);
    },
    [
      contractAddr,
      isConnected,
      isWrongNetwork,
      handleConnect,
      handleSwitchNetwork,
      liveEntryFee,
      entryFeeEth,
      writeContractAsync,
      address,
      sandbox.currentRoundId,
    ]
  );

  const claimPreviousReward = useCallback(async () => {
    if (!previousRound) return;
    setErrorMessage(null);

    if (IS_LIVE_CONTRACT && contractAddr) {
      try {
        setStatusMessage("스마트 컨트랙트에서 상금 수령 중...");
        const hash = await writeContractAsync({
          address: contractAddr,
          abi: randomfiAbi,
          functionName: "claimReward",
          args: [BigInt(previousRound.roundId)],
        });
        setLastTxHash(hash);
      } catch (err) {
        setStatusMessage(null);
        setErrorMessage(err instanceof Error ? err.message.split("\n")[0] : "수령에 실패했습니다.");
      }
      return;
    }

    setSandboxBusy(true);
    setStatusMessage("컨트랙트에서 지갑으로 상금 전송 중...");
    await new Promise((r) => setTimeout(r, 900));
    const fakeHash = randomHexHash();
    setSandbox((prev) => {
      const pid = previousRound.roundId;
      const existing = prev.entries[pid];
      if (!existing) return prev;
      return {
        ...prev,
        totalWins: prev.totalWins + 1,
        entries: {
          ...prev.entries,
          [pid]: { ...existing, claimed: true },
        },
      };
    });
    setLastTxHash(fakeHash);
    setStatusMessage(`Round #${previousRound.roundId} 보상 ${previousRewardEth.toFixed(5)} ETH 수령 완료!`);
    setSandboxBusy(false);
  }, [previousRound, contractAddr, writeContractAsync, previousRewardEth]);

  const resolveCurrentRound = useCallback(async () => {
    setErrorMessage(null);

    if (IS_LIVE_CONTRACT && contractAddr) {
      try {
        setStatusMessage("누구나 실행 가능한 온체인 정산(resolveRound) 호출 중...");
        const hash = await writeContractAsync({
          address: contractAddr,
          abi: randomfiAbi,
          functionName: "resolveRound",
          args: [BigInt(currentRound.roundId)],
        });
        setLastTxHash(hash);
      } catch (err) {
        setStatusMessage(null);
        setErrorMessage(err instanceof Error ? err.message.split("\n")[0] : "정산 호출에 실패했습니다.");
      }
      return;
    }

    // Sandbox simulation: resolve current round and open next round!
    setSandboxBusy(true);
    setStatusMessage("온체인 난수 생성 및 정산 실행 중...");
    await new Promise((r) => setTimeout(r, 1000));
    const winNum = Math.floor(Math.random() * 100);
    const now = Math.floor(Date.now() / 1000);

    setSandbox((prev) => {
      const rid = prev.currentRoundId;
      const r = prev.rounds[rid];
      const playerEntry = prev.entries[rid];
      let winWeight = 28; // simulated other winners
      if (playerEntry) {
        const d = getCircularDistance(playerEntry.guess, winNum);
        if (d <= TIERS[playerEntry.tier].tolerance) {
          winWeight += TIERS[playerEntry.tier].weight;
        }
      }
      // 15% chance of rollover jackpot if player didn't win
      const playerWon =
        playerEntry && getCircularDistance(playerEntry.guess, winNum) <= TIERS[playerEntry.tier].tolerance;
      const rolledOver = !playerWon && Math.random() < 0.25;
      if (rolledOver) winWeight = 0;

      const resolvedRound: RoundView = {
        ...r,
        winningNumber: winNum,
        totalWinningWeight: winWeight,
        resolved: true,
        rolledOver,
        resolver: address || "0xYou...Base",
      };

      const nextRoundId = rid + 1;
      const rolledIn = rolledOver ? r.totalPoolEth : 0;
      const nextRound: RoundView = {
        roundId: nextRoundId,
        startTime: now,
        endTime: now + 86400,
        totalPoolEth: Number((rolledIn + 0.0045).toFixed(6)),
        rolledInEth: rolledIn,
        totalParticipants: 45,
        totalWinningWeight: 0,
        winningNumber: 0,
        resolved: false,
        rolledOver: false,
        resolver: "0x0000000000000000000000000000000000000000",
        buckets: [4, 5, 6, 3, 5, 4, 6, 5, 4, 3],
      };

      return {
        ...prev,
        currentRoundId: nextRoundId,
        rounds: {
          ...prev.rounds,
          [rid]: resolvedRound,
          [nextRoundId]: nextRound,
        },
      };
    });

    setStatusMessage(`Round #${currentRound.roundId} 정산 완료! 당첨 번호는 ${winNum}번입니다.`);
    setSandboxBusy(false);
  }, [contractAddr, currentRound.roundId, writeContractAsync, address]);

  const resetSandbox = useCallback(() => {
    const fresh = createInitialSandboxState();
    setSandbox(fresh);
    setStatusMessage("체험 데이터가 초기화되었습니다.");
    setErrorMessage(null);
  }, []);

  return {
    isLiveContract: IS_LIVE_CONTRACT,
    contractAddress: CONTRACT_ADDRESS,
    targetChain,
    address,
    isConnected,
    isConnecting,
    isWrongNetwork,
    isBusy: isSigning || isConfirming || sandboxBusy,
    currentRound,
    previousRound,
    currentEntry,
    previousEntry,
    previousRewardEth,
    entryFeeEth,
    currentStreak: IS_LIVE_CONTRACT ? Number(liveStreak ?? 0n) : sandbox.currentStreak,
    bestStreak: IS_LIVE_CONTRACT ? Number(liveBestStreak ?? 0n) : sandbox.bestStreak,
    totalWins: IS_LIVE_CONTRACT ? Number(liveTotalWins ?? 0n) : sandbox.totalWins,
    activity: sandbox.activity,
    lastTxHash,
    statusMessage,
    errorMessage,
    handleConnect,
    handleDisconnect: disconnect,
    handleSwitchNetwork,
    enterRound,
    claimPreviousReward,
    resolveCurrentRound,
    resetSandbox,
  };
}
