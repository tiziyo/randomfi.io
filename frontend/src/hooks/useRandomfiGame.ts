import { useCallback, useEffect, useState } from "react";
import { formatUnits, stringToHex } from "viem";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useReadContract,
  useSignMessage,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { randomfiTokenAbi } from "../abi/randomfiTokenAbi";
import { API_BASE_URL, ENV_TOKEN_ADDRESS, targetChain } from "../config/wagmi";
import { PastRoundItem } from "../components/RoundHistoryModal";
import { WithdrawalItem } from "../components/WithdrawModal";
import {
  ActivityItem,
  PlayerEntryView,
  RoundView,
  TIERS,
  TOKEN_SYMBOL,
  TierId,
  formatRfi,
} from "../types/game";

const JWT_STORAGE_PREFIX = "randomfi_jwt_";

interface ApiStateResponse {
  config: {
    chainId: number;
    tokenAddress: string | null;
    onchainWithdrawEnabled: boolean;
    entryFeeRfi: number;
    faucetAmountRfi: number;
    minWithdrawRfi: number;
  };
  currentRound: RoundView;
  previousRound: RoundView | null;
  activity: ActivityItem[];
  user: {
    address: string;
    dbBalance: number;
    nextFaucetTime: number;
    currentStreak: number;
    bestStreak: number;
    totalWins: number;
    currentEntry: PlayerEntryView | null;
    previousEntry: PlayerEntryView | null;
    previousRewardRfi: number;
    withdrawals: WithdrawalItem[];
  } | null;
}

const EMPTY_ROUND: RoundView = {
  roundId: 1,
  startTime: Math.floor(Date.now() / 1000),
  endTime: Math.floor(Date.now() / 1000) + 600,
  totalPoolRfi: 0,
  rolledInRfi: 0,
  totalParticipants: 0,
  totalWinningWeight: 0,
  winningNumber: 0,
  resolved: false,
  rolledOver: false,
  resolver: "",
  buckets: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

function getStoredJwt(address?: string): string | null {
  if (!address) return null;
  try {
    return localStorage.getItem(`${JWT_STORAGE_PREFIX}${address.toLowerCase()}`);
  } catch {
    return null;
  }
}

function setStoredJwt(address: string, token: string | null) {
  try {
    const key = `${JWT_STORAGE_PREFIX}${address.toLowerCase()}`;
    if (token) localStorage.setItem(key, token);
    else localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export function useRandomfiGame() {
  const { address, isConnected, chain, connector } = useAccount();
  const {
    connect,
    connectors,
    isPending: isConnecting,
    error: connectError,
  } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { signMessageAsync } = useSignMessage();
  const { writeContractAsync, isPending: isWritingChain } = useWriteContract();

  const [jwtToken, setJwtToken] = useState<string | null>(() => getStoredJwt(address));
  const [apiState, setApiState] = useState<ApiStateResponse | null>(null);
  const [pastRounds, setPastRounds] = useState<PastRoundItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setJwtToken(getStoredJwt(address));
  }, [address]);

  useEffect(() => {
    if (connectError) {
      setErrorMessage(
        connectError.message.includes("Provider not found")
          ? "브라우저에 설치된 지갑이 없습니다. Coinbase Smart Wallet 또는 MetaMask 앱에서 열기를 이용해 주세요."
          : connectError.message.split("\n")[0]
      );
    }
  }, [connectError]);

  const fetchState = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (jwtToken) headers.Authorization = `Bearer ${jwtToken}`;
      const res = await fetch(`${API_BASE_URL}/api/state`, { headers });
      if (!res.ok) return;
      const data = (await res.json()) as ApiStateResponse;
      setApiState(data);
    } catch {
      // network error handled gracefully
    }
  }, [jwtToken]);

  useEffect(() => {
    void fetchState();
    const id = window.setInterval(() => void fetchState(), 8000);
    return () => window.clearInterval(id);
  }, [fetchState]);

  const tokenAddress = (apiState?.config.tokenAddress || ENV_TOKEN_ADDRESS || "") as
    | `0x${string}`
    | "";
  const hasTokenContract = /^0x[a-fA-F0-9]{40}$/.test(tokenAddress);

  // Real Base On-Chain RFI Balance
  const { data: liveWalletBalanceWei, refetch: refetchWalletBalance } = useReadContract({
    address: hasTokenContract ? (tokenAddress as `0x${string}`) : undefined,
    abi: randomfiTokenAbi,
    functionName: "balanceOf",
    args: [address!],
    query: { enabled: hasTokenContract && !!address, refetchInterval: 10000 },
  });

  const walletBalance = liveWalletBalanceWei
    ? Number(formatUnits(liveWalletBalanceWei, 18))
    : 0;

  const isAuthenticated = Boolean(isConnected && address && jwtToken && apiState?.user);
  const isWrongNetwork = Boolean(isConnected && chain?.id !== targetChain.id);

  const hasInjectedProvider =
    typeof window !== "undefined" &&
    Boolean((window as unknown as { ethereum?: unknown }).ethereum);

  // ---- Auth Actions ----
  const connectInjected = useCallback(() => {
    setErrorMessage(null);
    const injectedConnector = connectors.find((c) => c.id === "injected") ?? connectors[0];
    if (!injectedConnector) {
      setErrorMessage("브라우저 지갑을 찾을 수 없습니다.");
      return;
    }
    connect({ connector: injectedConnector, chainId: targetChain.id });
  }, [connect, connectors]);

  const connectCoinbase = useCallback(() => {
    setErrorMessage(null);
    const cbConnector =
      connectors.find((c) => c.id === "coinbaseWalletSDK" || c.name.toLowerCase().includes("coinbase")) ??
      connectors[1] ??
      connectors[0];
    if (!cbConnector) {
      setErrorMessage("Coinbase Smart Wallet 커넥터를 불러올 수 없습니다.");
      return;
    }
    connect({ connector: cbConnector, chainId: targetChain.id });
  }, [connect, connectors]);

  const handleConnect = useCallback(() => {
    if (hasInjectedProvider) {
      connectInjected();
    } else {
      connectCoinbase();
    }
  }, [hasInjectedProvider, connectInjected, connectCoinbase]);

  const handleSignIn = useCallback(async () => {
    if (!address) {
      handleConnect();
      return;
    }
    setErrorMessage(null);
    setIsBusy(true);
    try {
      setStatusMessage("지갑 무료 서명 로그인 요청 중 (가스비 0원)...");
      const nonceRes = await fetch(
        `${API_BASE_URL}/api/auth/nonce?address=${encodeURIComponent(address)}`
      );
      const nonceData = (await nonceRes.json()) as { message?: string; error?: string };
      if (!nonceRes.ok || !nonceData.message) {
        throw new Error(nonceData.error || "로그인 Nonce 발급 실패");
      }

      const msg = nonceData.message;
      let signature: string | null = null;

      // Resilient mobile-compatible personal_sign (handles iOS MetaMaskMobile, Android, & Coinbase Smart Wallet)
      const isUserRejected = (err: unknown): boolean => {
        const e = err as { code?: number; message?: string };
        return (
          e?.code === 4001 ||
          Boolean(e?.message && /user rejected|user denied|cancelled|canceled/i.test(e.message))
        );
      };

      const provider = (await connector?.getProvider?.().catch(() => null)) as {
        request?: (args: { method: string; params?: unknown[] }) => Promise<string>;
      } | null;

      if (provider?.request) {
        const attempts: Array<() => Promise<string>> = [
          () =>
            provider.request!({
              method: "personal_sign",
              params: [stringToHex(msg), address.toLowerCase()],
            }),
          () =>
            provider.request!({
              method: "personal_sign",
              params: [msg, address],
            }),
          () =>
            provider.request!({
              method: "personal_sign",
              params: [address.toLowerCase(), stringToHex(msg)],
            }),
        ];

        let lastErr: unknown = null;
        for (const attempt of attempts) {
          try {
            const sig = await attempt();
            if (typeof sig === "string" && sig.startsWith("0x")) {
              signature = sig;
              break;
            }
          } catch (err) {
            if (isUserRejected(err)) throw err;
            lastErr = err;
          }
        }

        if (!signature && lastErr) {
          // Final fallback via wagmi signMessageAsync
          signature = await signMessageAsync({ account: address, message: msg });
        }
      } else {
        signature = await signMessageAsync({ account: address, message: msg });
      }

      if (!signature) {
        throw new Error("지갑 서명을 받지 못했습니다.");
      }
      const verifyRes = await fetch(`${API_BASE_URL}/api/auth/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, signature }),
      });
      const verifyData = (await verifyRes.json()) as { token?: string; error?: string };
      if (!verifyRes.ok || !verifyData.token) {
        throw new Error(verifyData.error || "서명 검증 실패");
      }

      setStoredJwt(address, verifyData.token);
      setJwtToken(verifyData.token);
      setStatusMessage("지갑 로그인이 완료되었습니다! 이제 가스비 0원으로 무료 RFI를 받고 플레이하세요.");
    } catch (err) {
      setStatusMessage(null);
      setErrorMessage(err instanceof Error ? err.message.split("\n")[0] : "로그인이 취소되었습니다.");
    } finally {
      setIsBusy(false);
    }
  }, [address, connector, handleConnect, signMessageAsync]);

  const handleDisconnect = useCallback(() => {
    if (address) setStoredJwt(address, null);
    setJwtToken(null);
    disconnect();
  }, [address, disconnect]);

  const handleSwitchNetwork = useCallback(() => {
    switchChain({ chainId: targetChain.id });
  }, [switchChain]);

  // ---- Gasless DB Game Actions ----
  const authedPost = useCallback(
    async <T,>(path: string, body?: unknown): Promise<T> => {
      if (!jwtToken) {
        throw new Error("먼저 상단의 [무료 서명 로그인]을 완료해 주세요.");
      }
      const res = await fetch(`${API_BASE_URL}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwtToken}`,
        },
        body: body ? JSON.stringify(body) : "{}",
      });
      const data = (await res.json()) as T & { error?: string };
      if (!res.ok) {
        if (res.status === 401 && address) {
          setStoredJwt(address, null);
          setJwtToken(null);
        }
        throw new Error(data.error || "요청 처리에 실패했습니다.");
      }
      return data;
    },
    [jwtToken, address]
  );

  const claimDailyFaucet = useCallback(async () => {
    setErrorMessage(null);
    if (!isAuthenticated) {
      await handleSignIn();
      return;
    }
    setIsBusy(true);
    try {
      const data = await authedPost<{ amount: number; dbBalance: number }>("/api/faucet");
      setStatusMessage(
        `무료 +${formatRfi(data.amount)} ${TOKEN_SYMBOL}가 Randomfi DB에 즉시 지급되었습니다! (가스비 0원)`
      );
      await fetchState();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "무료 RFI 수령 실패");
    } finally {
      setIsBusy(false);
    }
  }, [isAuthenticated, handleSignIn, authedPost, fetchState]);

  const enterRound = useCallback(
    async (guess: number, tier: TierId) => {
      setErrorMessage(null);
      if (!isAuthenticated) {
        await handleSignIn();
        return;
      }
      setIsBusy(true);
      try {
        const data = await authedPost<{ roundId: number }>("/api/enter", { guess, tier });
        setStatusMessage(
          `Round #${data.roundId} 선택(#${guess.toString().padStart(2, "0")} · ${TIERS[tier].name})이 가스비 0원으로 기록되었습니다!`
        );
        await fetchState();
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "참여에 실패했습니다.");
      } finally {
        setIsBusy(false);
      }
    },
    [isAuthenticated, handleSignIn, authedPost, fetchState]
  );

  const resolveCurrentRound = useCallback(async () => {
    setErrorMessage(null);
    setIsBusy(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (jwtToken) headers.Authorization = `Bearer ${jwtToken}`;
      const res = await fetch(`${API_BASE_URL}/api/resolve`, { method: "POST", headers });
      const data = (await res.json()) as {
        resolvedRound?: RoundView;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "정산에 실패했습니다.");
      setStatusMessage(
        `Round #${data.resolvedRound?.roundId} 정산 완료! 당첨 숫자는 ${data.resolvedRound?.winningNumber}번입니다.`
      );
      await fetchState();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "정산 실패");
    } finally {
      setIsBusy(false);
    }
  }, [jwtToken, fetchState]);

  const fetchRoundHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const headers: Record<string, string> = {};
      if (jwtToken) headers.Authorization = `Bearer ${jwtToken}`;
      const res = await fetch(`${API_BASE_URL}/api/rounds/history?limit=30`, { headers });
      if (!res.ok) return;
      const data = (await res.json()) as { rounds?: PastRoundItem[] };
      setPastRounds(data.rounds ?? []);
    } catch {
      // ignore network error
    } finally {
      setLoadingHistory(false);
    }
  }, [jwtToken]);

  const claimRewardForRound = useCallback(
    async (roundId?: number) => {
      setErrorMessage(null);
      if (!isAuthenticated) {
        await handleSignIn();
        return;
      }
      setIsBusy(true);
      try {
        const data = await authedPost<{ roundId: number; reward: number }>("/api/claim-reward", {
          roundId: roundId ?? apiState?.previousRound?.roundId,
        });
        setStatusMessage(
          `제 ${data.roundId}회 당첨금 ${formatRfi(data.reward)} ${TOKEN_SYMBOL}가 Randomfi DB 잔액에 적립되었습니다! (가스비 0원)`
        );
        await Promise.all([fetchState(), fetchRoundHistory()]);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "보상 수령 실패");
      } finally {
        setIsBusy(false);
      }
    },
    [isAuthenticated, handleSignIn, authedPost, apiState?.previousRound?.roundId, fetchState, fetchRoundHistory]
  );

  const claimPreviousReward = useCallback(async () => {
    await claimRewardForRound(apiState?.previousRound?.roundId);
  }, [claimRewardForRound, apiState?.previousRound?.roundId]);

  // ---- Hybrid On-Chain Withdrawal (EIP-712 Voucher -> Base ERC-20 Mint) ----
  const executeVoucherOnChain = useCallback(
    async (voucher: {
      nonce: number;
      amount: number;
      amountWei: string;
      deadline: number;
      signature: string;
      tokenAddress: string;
    }) => {
      if (isWrongNetwork) {
        handleSwitchNetwork();
        return;
      }
      setStatusMessage("지갑에서 Base 온체인 RFI 수령 트랜잭션을 승인해 주세요...");
      const hash = await writeContractAsync({
        address: voucher.tokenAddress as `0x${string}`,
        abi: randomfiTokenAbi,
        functionName: "claimWithSignature",
        args: [
          BigInt(voucher.amountWei),
          BigInt(voucher.nonce),
          BigInt(voucher.deadline),
          voucher.signature as `0x${string}`,
        ],
      });
      setLastTxHash(hash);
      await authedPost("/api/withdraw/confirm", { nonce: voucher.nonce, txHash: hash });
      setStatusMessage(
        `${formatRfi(voucher.amount)} ${TOKEN_SYMBOL}가 Base 내 지갑으로 온체인 전송되었습니다!`
      );
      await Promise.all([fetchState(), refetchWalletBalance()]);
    },
    [isWrongNetwork, handleSwitchNetwork, writeContractAsync, authedPost, fetchState, refetchWalletBalance]
  );

  const withdrawToWallet = useCallback(
    async (amount: number) => {
      setErrorMessage(null);
      if (!isAuthenticated) {
        await handleSignIn();
        return;
      }
      setIsBusy(true);
      try {
        setStatusMessage("EIP-712 출금 바우처 발급 중...");
        const data = await authedPost<{
          voucher: {
            nonce: number;
            amount: number;
            amountWei: string;
            deadline: number;
            signature: string;
            tokenAddress: string;
          };
        }>("/api/withdraw/request", { amount });

        await executeVoucherOnChain(data.voucher);
      } catch (err) {
        setStatusMessage(null);
        setErrorMessage(
          err instanceof Error
            ? err.message.split("\n")[0]
            : "출금이 취소되었습니다. 출금 창에서 재시도하거나 만료 후 DB로 복구할 수 있습니다."
        );
        await fetchState();
      } finally {
        setIsBusy(false);
      }
    },
    [isAuthenticated, handleSignIn, authedPost, executeVoucherOnChain, fetchState]
  );

  const retryPendingWithdrawal = useCallback(
    async (w: WithdrawalItem) => {
      if (!tokenAddress) return;
      setErrorMessage(null);
      setIsBusy(true);
      try {
        await executeVoucherOnChain({
          nonce: w.nonce,
          amount: w.amount,
          amountWei: w.amountWei,
          deadline: w.deadline,
          signature: w.signature,
          tokenAddress,
        });
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message.split("\n")[0] : "지갑 수령 재시도에 실패했습니다."
        );
      } finally {
        setIsBusy(false);
      }
    },
    [tokenAddress, executeVoucherOnChain]
  );

  const refundExpiredWithdrawal = useCallback(
    async (nonce: number) => {
      setErrorMessage(null);
      setIsBusy(true);
      try {
        await authedPost("/api/withdraw/refund", { nonce });
        setStatusMessage("만료된 출금 금액이 Randomfi DB 잔액으로 안전하게 복구되었습니다.");
        await fetchState();
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "DB 잔액 복구에 실패했습니다.");
      } finally {
        setIsBusy(false);
      }
    },
    [authedPost, fetchState]
  );

  return {
    targetChain,
    tokenAddress,
    onchainWithdrawEnabled: Boolean(apiState?.config.onchainWithdrawEnabled),
    address,
    isConnected,
    isConnecting,
    isAuthenticated,
    isWrongNetwork,
    isBusy: isBusy || isWritingChain,
    currentRound: apiState?.currentRound ?? EMPTY_ROUND,
    previousRound: apiState?.previousRound ?? null,
    currentEntry: apiState?.user?.currentEntry ?? null,
    previousEntry: apiState?.user?.previousEntry ?? null,
    previousRewardRfi: apiState?.user?.previousRewardRfi ?? 0,
    entryFeeRfi: apiState?.config.entryFeeRfi ?? 10,
    faucetAmountRfi: apiState?.config.faucetAmountRfi ?? 100,
    minWithdrawRfi: apiState?.config.minWithdrawRfi ?? 100,
    dbBalance: apiState?.user?.dbBalance ?? 0,
    walletBalance,
    nextFaucetTime: apiState?.user?.nextFaucetTime ?? 0,
    currentStreak: apiState?.user?.currentStreak ?? 0,
    bestStreak: apiState?.user?.bestStreak ?? 0,
    totalWins: apiState?.user?.totalWins ?? 0,
    withdrawals: apiState?.user?.withdrawals ?? [],
    activity: apiState?.activity ?? [],
    pastRounds,
    loadingHistory,
    lastTxHash,
    statusMessage,
    errorMessage,
    hasInjectedProvider,
    handleConnect,
    connectInjected,
    connectCoinbase,
    handleSignIn,
    handleDisconnect,
    handleSwitchNetwork,
    claimDailyFaucet,
    enterRound,
    claimPreviousReward,
    claimRewardForRound,
    fetchRoundHistory,
    resolveCurrentRound,
    withdrawToWallet,
    retryPendingWithdrawal,
    refundExpiredWithdrawal,
  };
}
