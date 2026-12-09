import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  Coins,
  Dices,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Gift,
  History,
  KeyRound,
  Sparkles,
  Trophy,
  Wallet,
} from "lucide-react";
import { BrandKitModal } from "./components/BrandKitModal";
import { CrowdHeatmap } from "./components/CrowdHeatmap";
import { DocsModal, DocsTab } from "./components/DocsModal";
import { OnchainXray } from "./components/OnchainXray";
import { RoundCompareBoard } from "./components/RoundCompareBoard";
import { RoundHistoryModal } from "./components/RoundHistoryModal";
import { WalletConnectModal } from "./components/WalletConnectModal";
import { WithdrawModal } from "./components/WithdrawModal";
import { useRandomfiGame } from "./hooks/useRandomfiGame";
import {
  TIERS,
  TOKEN_SYMBOL,
  TierId,
  estimatePayout,
  formatRfi,
  shortenAddress,
} from "./types/game";

function formatCountdown(secondsLeft: number): string {
  if (secondsLeft <= 0) return "00:00:00";
  const h = Math.floor(secondsLeft / 3600);
  const m = Math.floor((secondsLeft % 3600) / 60);
  const s = secondsLeft % 60;
  return [h, m, s].map((v) => v.toString().padStart(2, "0")).join(":");
}

export default function App() {
  const game = useRandomfiGame();

  const [guess, setGuess] = useState<number>(42);
  const [tier, setTier] = useState<TierId>(1);
  const [isRollingDice, setIsRollingDice] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [brandKitOpen, setBrandKitOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [docsTab, setDocsTab] = useState<DocsTab>("guide");
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Trigger lightweight CSS confetti burst on celebratory status updates
  useEffect(() => {
    if (
      game.statusMessage &&
      (game.statusMessage.includes("지급되었습니다") ||
        game.statusMessage.includes("기록되었습니다") ||
        game.statusMessage.includes("적립되었습니다") ||
        game.statusMessage.includes("전송되었습니다"))
    ) {
      setConfettiKey((k) => k + 1);
    }
  }, [game.statusMessage]);

  const secondsLeft = Math.max(0, game.currentRound.endTime - nowSec);
  const canResolve = !game.currentRound.resolved && secondsLeft === 0;
  const faucetCooldownLeft = Math.max(0, game.nextFaucetTime - nowSec);
  const canClaimFaucet = faucetCooldownLeft === 0;

  const activeGuess = game.currentEntry ? game.currentEntry.guess : guess;
  const activeTier = game.currentEntry ? game.currentEntry.tier : tier;
  const selectedTierMeta = TIERS[activeTier];

  const payoutEstimate = estimatePayout({
    totalPoolRfi: game.currentRound.totalPoolRfi,
    entryFeeRfi: game.entryFeeRfi,
    buckets: game.currentRound.buckets,
    guess: activeGuess,
    tier: activeTier,
    alreadyEntered: Boolean(game.currentEntry),
  });

  const handleRandomPick = () => {
    if (isRollingDice) return;
    setIsRollingDice(true);
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      setGuess(Math.floor(Math.random() * 100));
      if (ticks >= 9) {
        window.clearInterval(timer);
        setIsRollingDice(false);
      }
    }, 48);
  };

  const tierBallClass =
    tier === 0 ? "lotto-ball-emerald" : tier === 1 ? "lotto-ball-blue" : "lotto-ball-wild";

  const tierEmoji: Record<TierId, string> = {
    0: "🛡️",
    1: "⚡",
    2: "🔥",
  };

  const openHistoryModal = () => {
    setHistoryOpen(true);
    void game.fetchRoundHistory();
  };

  const openDocs = (tab: DocsTab) => {
    setDocsTab(tab);
    setDocsOpen(true);
  };

  return (
    <div className="bg-mesh-canvas min-h-screen text-slate-100">
      {/* Lightweight Celebration Confetti Burst */}
      {confettiKey > 0 && (
        <div key={confettiKey} aria-hidden="true">
          {[
            { left: "18%", bg: "#38bdf8", delay: "0ms" },
            { left: "28%", bg: "#34d399", delay: "60ms" },
            { left: "38%", bg: "#f472b6", delay: "30ms" },
            { left: "48%", bg: "#fbbf24", delay: "90ms" },
            { left: "58%", bg: "#60a5fa", delay: "40ms" },
            { left: "68%", bg: "#c084fc", delay: "80ms" },
            { left: "78%", bg: "#2dd4bf", delay: "20ms" },
            { left: "86%", bg: "#f97316", delay: "70ms" },
          ].map((c, idx) => (
            <span
              key={idx}
              className="confetti-piece"
              style={{ left: c.left, backgroundColor: c.bg, animationDelay: c.delay }}
            />
          ))}
        </div>
      )}

      {/* Top Navigation — Mobile-Optimized Glass Header */}
      <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-slate-950/80 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-3.5 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-2">
            {/* Brand */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              <img
                src="/brand/randomfi-logo-192.png"
                alt="RandomFi Logo"
                className="h-9 w-9 rounded-xl shadow-lg shadow-blue-500/20 ring-1 ring-blue-400/30 sm:h-10 sm:w-10"
              />
              <div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                    RandomFi
                  </span>
                  <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-300">
                    BASE · {TOKEN_SYMBOL}
                  </span>
                </div>
                <p className="hidden text-xs text-slate-400 sm:block">
                  평소엔 가스비 0원 · 원할 때 내 지갑으로 출금
                </p>
              </div>
            </div>

            {/* Desktop Balance + Wallet Controls */}
            <div className="flex items-center gap-2">
              {game.isAuthenticated && (
                <div className="hidden items-center gap-2 md:flex">
                  <div
                    title="Randomfi DB 잔액 (무료 게임용 · 가스비 0원)"
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-300"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    <span className="text-[10px] text-emerald-200/80">DB</span>
                    <span className="font-mono-num">{formatRfi(game.dbBalance)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setWithdrawOpen(true)}
                    title="Base 온체인 내 지갑 잔액 (클릭하여 DB → 지갑 출금)"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-500/15 px-2.5 py-1.5 text-xs font-bold text-blue-200 transition hover:bg-blue-500/25"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5 text-blue-300" />
                    <span className="text-[10px] text-blue-200/80">지갑</span>
                    <span className="font-mono-num">{formatRfi(game.walletBalance)}</span>
                    <span className="rounded bg-blue-500/30 px-1.5 py-0.5 text-[10px]">옮기기</span>
                  </button>

                  <button
                    type="button"
                    onClick={game.claimDailyFaucet}
                    disabled={game.isBusy || !canClaimFaucet}
                    title={
                      canClaimFaucet
                        ? `무료 ${formatRfi(game.faucetAmountRfi)} ${TOKEN_SYMBOL} 받기`
                        : `다음 무료 ${TOKEN_SYMBOL} 충전까지 남은 시간`
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 px-2.5 py-1.5 text-xs font-bold text-fuchsia-200 transition hover:bg-fuchsia-500/25 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <Gift className="h-3.5 w-3.5 text-fuchsia-300" />
                    {canClaimFaucet ? (
                      <span>
                        무료 +{formatRfi(game.faucetAmountRfi)} {TOKEN_SYMBOL}
                      </span>
                    ) : (
                      <span className="font-mono-num">
                        무료충전 {formatCountdown(faucetCooldownLeft)}
                      </span>
                    )}
                  </button>

                  <div
                    title={`최고 연속 기록: ${game.bestStreak}회`}
                    className="hidden items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-300 lg:flex"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span className="font-mono-num">{game.currentStreak}</span>
                  </div>
                </div>
              )}

              {/* Wallet Connect / Free Sign-In */}
              {game.isConnected && game.address ? (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {!game.isAuthenticated && (
                    <button
                      type="button"
                      onClick={game.handleSignIn}
                      disabled={game.isBusy}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-2.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60 sm:px-3"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>무료 로그인</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={game.handleDisconnect}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/90 px-2.5 py-1.5 font-mono-num text-xs font-semibold text-slate-200 transition hover:border-slate-500 sm:px-3"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    {shortenAddress(game.address)}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setWalletModalOpen(true)}
                  disabled={game.isConnecting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-blue-500/25 transition hover:bg-blue-400 disabled:opacity-60"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  {game.isConnecting ? "연결 중..." : "지갑 연결"}
                </button>
              )}
            </div>
          </div>

          {/* Mobile Compact Balance & Faucet Action Bar (visible < md when authenticated) */}
          {game.isAuthenticated && (
            <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-white/[0.06] pt-2.5 md:hidden">
              <div className="flex items-center justify-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2 py-2 text-[11px] font-bold text-emerald-300">
                <Coins className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono-num truncate">DB {formatRfi(game.dbBalance)}</span>
              </div>

              <button
                type="button"
                onClick={() => setWithdrawOpen(true)}
                className="flex items-center justify-center gap-1 rounded-xl border border-blue-500/40 bg-blue-500/15 px-2 py-2 text-[11px] font-bold text-blue-200 active:scale-[0.98]"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-blue-300" />
                <span className="font-mono-num truncate">
                  지갑 {formatRfi(game.walletBalance)}
                </span>
              </button>

              <button
                type="button"
                onClick={game.claimDailyFaucet}
                disabled={game.isBusy || !canClaimFaucet}
                className="flex items-center justify-center gap-1 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 px-2 py-2 text-[11px] font-bold text-fuchsia-200 active:scale-[0.98] disabled:opacity-70"
              >
                <Gift className="h-3.5 w-3.5 shrink-0 text-fuchsia-300" />
                <span className="font-mono-num truncate">
                  {canClaimFaucet ? `+${formatRfi(game.faucetAmountRfi)}` : formatCountdown(faucetCooldownLeft)}
                </span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl space-y-5 px-3.5 py-5 sm:space-y-6 sm:px-6 sm:py-8">
        {/* Onboarding banner for connected-but-unsigned or disconnected users */}
        {!game.isAuthenticated && (
          <div className="glass-card flex flex-col justify-between gap-3 rounded-2xl border-blue-500/30 bg-blue-950/25 px-4 py-3.5 text-xs text-blue-100 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2 sm:items-center">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-300 sm:mt-0" />
              <span className="leading-relaxed">
                <strong>ETH가 0원이어도 바로 시작할 수 있습니다!</strong> 지갑 연결 후{" "}
                <strong>무료 서명 로그인(가스비 0원)</strong>을 하면 무료{" "}
                <strong>
                  +{formatRfi(game.faucetAmountRfi)} {TOKEN_SYMBOL}
                </strong>
                를 받아 게임하고, 원할 때 내 Base 지갑으로 출금할 수 있습니다.
              </span>
            </div>
            <button
              type="button"
              onClick={() => (game.isConnected ? void game.handleSignIn() : setWalletModalOpen(true))}
              disabled={game.isBusy || game.isConnecting}
              className="shrink-0 rounded-xl bg-blue-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-md shadow-blue-500/25 transition hover:bg-blue-400 disabled:opacity-60"
            >
              {game.isConnected ? "무료 서명 로그인 (가스비 0원)" : "지갑 연결하고 시작하기"}
            </button>
          </div>
        )}

        {/* Status / Error Toast Banner */}
        {game.statusMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 sm:text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{game.statusMessage}</span>
          </div>
        )}
        {game.errorMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 sm:text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{game.errorMessage}</span>
          </div>
        )}

        {/* Unified 3-Row Lottery Board: Previous -> Active -> Next */}
        <RoundCompareBoard
          previousRound={game.previousRound}
          previousEntry={game.previousEntry}
          previousRewardRfi={game.previousRewardRfi}
          currentRound={game.currentRound}
          currentEntry={game.currentEntry}
          secondsLeft={secondsLeft}
          canResolve={canResolve}
          isBusy={game.isBusy}
          onClaimPrevious={game.claimPreviousReward}
          onResolveCurrent={game.resolveCurrentRound}
          onOpenHistory={openHistoryModal}
        />

        {/* Equal-Height Side-by-Side Row: Live Crowd Heatmap + Number Picker */}
        <div className="grid items-stretch gap-5 lg:grid-cols-12">
          {/* Left: Live Crowd Heatmap (6 cols, equal height) */}
          <div className="flex flex-col lg:col-span-6">
            <CrowdHeatmap
              buckets={game.currentRound.buckets}
              selectedGuess={activeGuess}
              selectedTier={activeTier}
              onSelectBucketCenter={(n) => {
                if (!game.currentEntry) setGuess(n);
              }}
            />
          </div>

          {/* Right: Interactive Pick & Submit Card (6 cols, equal height) */}
          <section className="glass-card flex h-full flex-col justify-between rounded-2xl p-4 sm:p-6 lg:col-span-6">
            {game.currentEntry ? (
              <div className="flex flex-1 flex-col items-center justify-center space-y-5 py-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-white">
                    제 {game.currentRound.roundId}회 참여 완료!
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-400">
                    내 선택이 안전하게 기록되었습니다. 추첨 마감 후 결과를 확인하고 당첨된{" "}
                    {TOKEN_SYMBOL}를 원할 때 내 지갑으로 옮겨보세요!
                  </p>
                </div>
                <div className="inline-flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-white/10 bg-slate-950/80 px-5 py-3.5">
                  <div>
                    <div className="text-[11px] text-slate-400">선택 숫자</div>
                    <div className="font-mono-num text-2xl font-extrabold text-blue-400">
                      {game.currentEntry.guess.toString().padStart(2, "0")}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-slate-800" />
                  <div>
                    <div className="text-[11px] text-slate-400">리스크 티어</div>
                    <div className="text-base font-bold text-white">
                      {TIERS[game.currentEntry.tier].name} ({TIERS[game.currentEntry.tier].weight}x)
                    </div>
                  </div>
                  <div className="h-8 w-px bg-slate-800" />
                  <div>
                    <div className="text-[11px] text-slate-400">적중 시 예상 당첨금</div>
                    <div className="font-mono-num text-lg font-extrabold text-emerald-300">
                      ~{formatRfi(payoutEstimate.estimatedPayoutRfi)} {TOKEN_SYMBOL}
                    </div>
                  </div>
                </div>
                {canResolve && (
                  <button
                    type="button"
                    onClick={game.resolveCurrentRound}
                    disabled={game.isBusy}
                    className="rounded-xl bg-amber-500 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 disabled:opacity-60"
                  >
                    {game.isBusy ? "정산 실행 중..." : "라운드 마감 정산하기 (무료)"}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between gap-5">
                {/* Step 1: Number Picker */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="guess-slider" className="text-sm font-bold text-white">
                      1. 오늘의 행운 숫자 선택 (00–99)
                    </label>
                    <button
                      type="button"
                      onClick={handleRandomPick}
                      disabled={isRollingDice}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/20 active:scale-95 disabled:opacity-70"
                    >
                      <Dices className={`h-3.5 w-3.5 text-cyan-300 ${isRollingDice ? "animate-spin" : ""}`} />
                      {isRollingDice ? "돌리는 중..." : "🎲 럭키 룰렛"}
                    </button>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-4">
                    <input
                      id="guess-slider"
                      type="range"
                      min={0}
                      max={99}
                      value={guess}
                      style={{ ["--progress" as string]: `${guess}%` }}
                      onChange={(e) => setGuess(Number(e.target.value))}
                      className="randomfi-slider h-2 flex-1"
                    />
                    <div
                      className={`lotto-ball ${tierBallClass} h-14 w-14 shrink-0 text-2xl transition-transform duration-150 sm:h-16 sm:w-16 sm:text-3xl ${
                        isRollingDice ? "scale-110" : ""
                      }`}
                    >
                      {guess.toString().padStart(2, "0")}
                    </div>
                  </div>
                </div>

                {/* Step 2: Risk Tier Selector */}
                <div className="space-y-2.5">
                  <div className="text-sm font-bold text-white">2. 리스크 & 배당 티어 선택</div>
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {TIERS.map((t) => {
                      const active = tier === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTier(t.id)}
                          aria-pressed={active}
                          className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition duration-200 hover:-translate-y-0.5 sm:rounded-2xl sm:p-3.5 ${
                            active
                              ? `${t.accentClass} scale-[1.02] ring-2 ring-inset ring-white/20 shadow-lg`
                              : "border-white/[0.07] bg-slate-950/60 text-slate-300 hover:border-slate-600"
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className="text-xs font-extrabold sm:text-sm">
                              {tierEmoji[t.id]} {t.name}
                            </span>
                            <span className="font-mono-num rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold sm:text-xs">
                              {t.weight}x
                            </span>
                          </div>
                          <span className="mt-1 text-[11px] font-semibold opacity-90">
                            {t.chanceLabel}
                          </span>
                          <span className="mt-1 hidden text-[11px] leading-snug text-slate-400 sm:block">
                            {t.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2.5: Live Estimated Payout Preview */}
                <div className="flex flex-col gap-2 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/40 via-slate-950/80 to-blue-950/40 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <Trophy className="h-3.5 w-3.5" />
                      #{guess.toString().padStart(2, "0")}번 적중 시 예상 당첨금
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {payoutEstimate.isSoloWin ? (
                        <>
                          주변 경쟁자 0명 → <strong className="text-emerald-200">풀 100% 독식!</strong>{" "}
                          (경쟁 발생 시 가중치{" "}
                          <strong className="font-mono-num text-white">
                            {payoutEstimate.myWeight}x
                          </strong>{" "}
                          적용)
                        </>
                      ) : (
                        <>
                          현재 풀({formatRfi(payoutEstimate.projectedPoolRfi)} {TOKEN_SYMBOL}) ·{" "}
                          <strong className="font-mono-num text-white">
                            {payoutEstimate.myWeight}x
                          </strong>{" "}
                          가중치 예상 지분{" "}
                          <span className="font-mono-num font-semibold text-slate-200">
                            {payoutEstimate.sharePercent.toFixed(1)}%
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-baseline gap-2 sm:text-right">
                    <span className="font-mono-num text-xl font-extrabold text-emerald-300 sm:text-2xl">
                      ~{formatRfi(payoutEstimate.estimatedPayoutRfi)} {TOKEN_SYMBOL}
                    </span>
                    <span className="font-mono-num rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-200">
                      약 {payoutEstimate.multiplier.toFixed(1)}배
                    </span>
                  </div>
                </div>

                {/* Step 3: Submit CTA */}
                <div className="flex flex-col gap-3 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-slate-400">
                    선택:{" "}
                    <strong className="font-mono-num text-white">
                      #{guess.toString().padStart(2, "0")}
                    </strong>{" "}
                    · <strong className="text-white">{selectedTierMeta.name}</strong> (±
                    {selectedTierMeta.tolerance}) ·{" "}
                    <strong className="font-mono-num text-emerald-300">
                      {formatRfi(game.entryFeeRfi)} {TOKEN_SYMBOL}
                    </strong>
                  </div>

                  {canResolve ? (
                    <button
                      type="button"
                      onClick={game.resolveCurrentRound}
                      disabled={game.isBusy}
                      className="w-full rounded-xl bg-amber-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 disabled:opacity-60 sm:w-auto"
                    >
                      {game.isBusy ? "정산 실행 중..." : "라운드 마감 정산하기 (무료)"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!game.isConnected) {
                          setWalletModalOpen(true);
                          return;
                        }
                        void game.enterRound(guess, tier);
                      }}
                      disabled={game.isBusy}
                      className="w-full rounded-xl bg-gradient-to-r from-blue-500 to-indigo-500 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-blue-500/25 transition hover:from-blue-400 hover:to-indigo-400 active:scale-[0.99] disabled:opacity-60 sm:w-auto"
                    >
                      {game.isBusy
                        ? "처리 중..."
                        : !game.isAuthenticated
                          ? "지갑 로그인 후 무료 참여"
                          : `선택 기록하기 (${formatRfi(game.entryFeeRfi)} ${TOKEN_SYMBOL})`}
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Bottom Full-Width: Live Activity Feed */}
        <OnchainXray
          tokenAddress={game.tokenAddress}
          lastTxHash={game.lastTxHash}
          activity={game.activity}
        />
      </main>

      {/* Modals */}
      <WalletConnectModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        hasInjectedProvider={game.hasInjectedProvider}
        isConnecting={game.isConnecting}
        onConnectInjected={game.connectInjected}
        onConnectCoinbase={game.connectCoinbase}
      />

      <WithdrawModal
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        dbBalance={game.dbBalance}
        walletBalance={game.walletBalance}
        minWithdrawRfi={game.minWithdrawRfi}
        onchainWithdrawEnabled={game.onchainWithdrawEnabled}
        isBusy={game.isBusy}
        withdrawals={game.withdrawals}
        onRequestWithdraw={game.withdrawToWallet}
        onRetryWithdraw={game.retryPendingWithdrawal}
        onRefundExpired={game.refundExpiredWithdrawal}
      />

      <RoundHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        rounds={game.pastRounds}
        loading={game.loadingHistory}
        isBusy={game.isBusy}
        onClaimRound={game.claimRewardForRound}
      />

      <DocsModal
        open={docsOpen}
        tab={docsTab}
        onChangeTab={setDocsTab}
        onClose={() => setDocsOpen(false)}
      />

      <BrandKitModal open={brandKitOpen} onClose={() => setBrandKitOpen(false)} />

      {/* Rich Footer with 사용법 · 백서 · 과거 회차 · GitHub · 로고 다운로드 */}
      <footer className="mt-10 border-t border-white/[0.07] bg-slate-950/60 py-8 text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/brand/randomfi-logo-64.png"
              alt="RandomFi"
              className="h-6 w-6 rounded-lg ring-1 ring-white/10"
            />
            <span className="font-semibold text-slate-300">RandomFi</span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-500">Base Hybrid Arena ({TOKEN_SYMBOL})</span>
          </div>

          <nav aria-label="푸터 메뉴" className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => openDocs("guide")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 font-semibold text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5 text-blue-400" />
              사용법
            </button>
            <button
              type="button"
              onClick={() => openDocs("whitepaper")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 font-semibold text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <FileText className="h-3.5 w-3.5 text-indigo-400" />
              백서
            </button>
            <button
              type="button"
              onClick={openHistoryModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 font-semibold text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <History className="h-3.5 w-3.5 text-emerald-400" />
              과거 회차
            </button>
            <a
              href="https://github.com/tiziyo/randomfi.io"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 font-semibold text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              GitHub
              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
            </a>
            <button
              type="button"
              onClick={() => setBrandKitOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 font-semibold text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <Download className="h-3.5 w-3.5 text-fuchsia-400" />
              로고 다운로드
            </button>
          </nav>
        </div>
      </footer>
    </div>
  );
}
