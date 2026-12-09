import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Coins,
  Dices,
  Flame,
  Gift,
  KeyRound,
  Sparkles,
  Trophy,
  Wallet,
} from "lucide-react";
import { CrowdHeatmap } from "./components/CrowdHeatmap";
import { OnchainXray } from "./components/OnchainXray";
import { WithdrawModal } from "./components/WithdrawModal";
import { YesterdayRevealCard } from "./components/YesterdayRevealCard";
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
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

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
    setGuess(Math.floor(Math.random() * 100));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Subtle radial glow background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.18),_transparent_70%)]"
      />

      {/* Top Navigation */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-500/25">
              <Dices className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-white">Randomfi</span>
                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-300">
                  BASE · {TOKEN_SYMBOL}
                </span>
              </div>
              <p className="hidden text-xs text-slate-400 sm:block">
                평소엔 가스비 0원 · 원할 때 내 지갑으로 출금
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Dual Balance Display: Randomfi DB vs Base On-Chain Wallet */}
            {game.isAuthenticated && (
              <>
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
                  <span className="hidden rounded bg-blue-500/30 px-1.5 py-0.5 text-[10px] sm:inline">
                    옮기기
                  </span>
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
                    <span>무료 +{formatRfi(game.faucetAmountRfi)} {TOKEN_SYMBOL}</span>
                  ) : (
                    <span className="font-mono-num">
                      무료충전 {formatCountdown(faucetCooldownLeft)}
                    </span>
                  )}
                </button>
              </>
            )}

            {/* Streak pill */}
            {game.isAuthenticated && (
              <div
                title={`최고 연속 기록: ${game.bestStreak}일`}
                className="hidden items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-300 lg:flex"
              >
                <Flame className="h-3.5 w-3.5" />
                <span className="font-mono-num">{game.currentStreak}</span>
              </div>
            )}

            {/* Wallet Connect / Free Sign-In */}
            {game.isConnected && game.address ? (
              <div className="flex items-center gap-2">
                {!game.isAuthenticated && (
                  <button
                    type="button"
                    onClick={game.handleSignIn}
                    disabled={game.isBusy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    무료 서명 로그인
                  </button>
                )}
                <button
                  type="button"
                  onClick={game.handleDisconnect}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono-num text-xs font-semibold text-slate-200 transition hover:border-slate-500"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  {shortenAddress(game.address)}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={game.handleConnect}
                disabled={game.isConnecting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition hover:bg-blue-400 disabled:opacity-60"
              >
                <Wallet className="h-3.5 w-3.5" />
                {game.isConnecting ? "연결 중..." : "지갑 연결"}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Onboarding banner for connected-but-unsigned or disconnected users */}
        {!game.isAuthenticated && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-500/30 bg-blue-500/10 px-4 py-3.5 text-xs text-blue-100">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-blue-300" />
              <span>
                <strong>ETH가 0원이어도 바로 시작할 수 있습니다!</strong> 지갑 연결 후{" "}
                <strong>무료 서명 로그인(가스비 0원)</strong>을 하면 매일 무료{" "}
                <strong>+{formatRfi(game.faucetAmountRfi)} {TOKEN_SYMBOL}</strong>를 받아 게임하고,
                원할 때 내 Base 지갑으로 출금할 수 있습니다.
              </span>
            </div>
            <button
              type="button"
              onClick={game.isConnected ? game.handleSignIn : game.handleConnect}
              disabled={game.isBusy || game.isConnecting}
              className="rounded-xl bg-blue-500 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-blue-500/25 transition hover:bg-blue-400 disabled:opacity-60"
            >
              {game.isConnected ? "무료 서명 로그인 (가스비 0원)" : "지갑 연결하고 시작하기"}
            </button>
          </div>
        )}

        {/* Status / Error Toast Banner */}
        {game.statusMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{game.statusMessage}</span>
          </div>
        )}
        {game.errorMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{game.errorMessage}</span>
          </div>
        )}

        {/* Yesterday's Result Reveal Card */}
        {game.previousRound && (
          <YesterdayRevealCard
            round={game.previousRound}
            entry={game.previousEntry}
            rewardRfi={game.previousRewardRfi}
            isBusy={game.isBusy}
            onClaim={game.claimPreviousReward}
          />
        )}

        {/* Main 2-Column Arena */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Today's Active Arena (8 cols) */}
          <div className="space-y-5 lg:col-span-8">
            {/* Hero Stats Bar */}
            <section className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>현재 라운드</span>
                  <Clock className="h-4 w-4 text-blue-400" />
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono-num text-2xl font-extrabold text-white">
                    #{game.currentRound.roundId}
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-blue-300">
                    {formatCountdown(secondsLeft)} 남음
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>실시간 상금 풀</span>
                  <Trophy className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono-num text-2xl font-extrabold text-emerald-300">
                    {formatRfi(game.currentRound.totalPoolRfi)}
                  </span>
                  <span className="text-xs font-semibold text-slate-400">{TOKEN_SYMBOL}</span>
                </div>
                {game.currentRound.rolledInRfi > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-amber-300">
                    +{formatRfi(game.currentRound.rolledInRfi)} {TOKEN_SYMBOL} 이월 잭팟 포함!
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>오늘 참여자 / 참가비</span>
                  <Sparkles className="h-4 w-4 text-fuchsia-400" />
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono-num text-2xl font-extrabold text-white">
                    {game.currentRound.totalParticipants}
                  </span>
                  <span className="text-xs text-slate-400">
                    명 · {formatRfi(game.entryFeeRfi)} {TOKEN_SYMBOL}
                  </span>
                </div>
              </div>
            </section>

            {/* Live Crowd Heatmap */}
            <CrowdHeatmap
              buckets={game.currentRound.buckets}
              selectedGuess={activeGuess}
              selectedTier={activeTier}
              onSelectBucketCenter={(n) => {
                if (!game.currentEntry) setGuess(n);
              }}
            />

            {/* Interactive Pick & Submit Card */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
              {game.currentEntry ? (
                <div className="space-y-4 py-4 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-xl font-extrabold text-white">
                      Round #{game.currentRound.roundId} 참여 완료!
                    </h2>
                    <p className="mt-1 text-sm text-slate-400">
                      내 선택이 기록되었습니다. 라운드 마감 후 결과를 확인하고 당첨된 {TOKEN_SYMBOL}를
                      원할 때 내 지갑으로 옮겨보세요!
                    </p>
                  </div>
                  <div className="mx-auto inline-flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-slate-700 bg-slate-950 px-6 py-3">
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
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={game.resolveCurrentRound}
                        disabled={game.isBusy}
                        className="rounded-xl bg-amber-500 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 disabled:opacity-60"
                      >
                        {game.isBusy ? "정산 실행 중..." : "라운드 마감 정산하기 (무료)"}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Step 1: Number Picker */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label htmlFor="guess-slider" className="text-sm font-bold text-white">
                        1. 오늘의 행운 숫자 선택 (00–99)
                      </label>
                      <button
                        type="button"
                        onClick={handleRandomPick}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-blue-400 hover:text-white"
                      >
                        <Dices className="h-3.5 w-3.5 text-blue-400" />
                        랜덤 추천
                      </button>
                    </div>

                    <div className="flex items-center gap-4">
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
                      <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl border border-blue-500/40 bg-slate-950 font-mono-num text-3xl font-extrabold text-blue-400">
                        {guess.toString().padStart(2, "0")}
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Risk Tier Selector */}
                  <div className="space-y-3">
                    <div className="text-sm font-bold text-white">2. 리스크 & 배당 티어 선택</div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {TIERS.map((t) => {
                        const active = tier === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setTier(t.id)}
                            aria-pressed={active}
                            className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                              active
                                ? `${t.accentClass} ring-2 ring-inset ring-white/15`
                                : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                            }`}
                          >
                            <div className="flex w-full items-center justify-between">
                              <span className="text-base font-extrabold">{t.name}</span>
                              <span className="font-mono-num rounded-md bg-slate-950/70 px-2 py-0.5 text-xs font-bold">
                                {t.weight}x 배당
                              </span>
                            </div>
                            <span className="mt-1 text-xs font-semibold opacity-90">
                              {t.koreanName} · {t.chanceLabel}
                            </span>
                            <span className="mt-2 text-[11px] leading-snug text-slate-400">
                              {t.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2.5: Live Estimated Payout Preview */}
                  <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/40 via-slate-950/80 to-blue-950/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                        <Trophy className="h-3.5 w-3.5" />
                        #{guess.toString().padStart(2, "0")}번 적중 시 예상 당첨금
                      </div>
                      <p className="text-[11px] text-slate-400">
                        현재 풀({formatRfi(payoutEstimate.projectedPoolRfi)} {TOKEN_SYMBOL}) · 주변 군중
                        밀도 기준 예상 지분{" "}
                        <span className="font-mono-num font-semibold text-slate-200">
                          {payoutEstimate.sharePercent.toFixed(1)}%
                        </span>
                      </p>
                    </div>
                    <div className="flex items-baseline gap-2 sm:text-right">
                      <span className="font-mono-num text-2xl font-extrabold text-emerald-300">
                        ~{formatRfi(payoutEstimate.estimatedPayoutRfi)} {TOKEN_SYMBOL}
                      </span>
                      <span className="font-mono-num rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-200">
                        약 {payoutEstimate.multiplier.toFixed(1)}배
                      </span>
                    </div>
                  </div>

                  {/* Step 3: Submit CTA */}
                  <div className="flex flex-col gap-3 border-t border-slate-800 pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs text-slate-400">
                      선택 요약:{" "}
                      <strong className="font-mono-num text-white">
                        #{guess.toString().padStart(2, "0")}
                      </strong>{" "}
                      · <strong className="text-white">{selectedTierMeta.name}</strong> (±
                      {selectedTierMeta.tolerance}) · DB 참가비{" "}
                      <strong className="font-mono-num text-emerald-300">
                        {formatRfi(game.entryFeeRfi)} {TOKEN_SYMBOL} (가스비 0원)
                      </strong>
                    </div>

                    {canResolve ? (
                      <button
                        type="button"
                        onClick={game.resolveCurrentRound}
                        disabled={game.isBusy}
                        className="rounded-xl bg-amber-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 disabled:opacity-60"
                      >
                        {game.isBusy ? "정산 실행 중..." : "라운드 마감 정산하기 (무료)"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => game.enterRound(guess, tier)}
                        disabled={game.isBusy}
                        className="rounded-xl bg-gradient-to-r from-blue-500 to-indigo-500 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-500/25 transition hover:from-blue-400 hover:to-indigo-400 active:scale-[0.99] disabled:opacity-60"
                      >
                        {game.isBusy
                          ? "처리 중..."
                          : !game.isAuthenticated
                            ? "지갑 로그인 후 무료 참여하기"
                            : `오늘의 선택 기록하기 (${formatRfi(game.entryFeeRfi)} ${TOKEN_SYMBOL})`}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right: Dual Balance & On-Chain Status Panel (4 cols) */}
          <div className="lg:col-span-4">
            <OnchainXray
              tokenAddress={game.tokenAddress}
              onchainWithdrawEnabled={game.onchainWithdrawEnabled}
              chainName={game.targetChain.name}
              totalPoolRfi={game.currentRound.totalPoolRfi}
              dbBalance={game.dbBalance}
              walletBalance={game.walletBalance}
              lastTxHash={game.lastTxHash}
              activity={game.activity}
            />
          </div>
        </div>
      </main>

      {/* Hybrid On-Chain Withdraw Modal */}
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

      <footer className="mt-10 border-t border-slate-900 py-6 text-center text-xs text-slate-500">
        Randomfi · Hybrid Web2.5 Arena on Base · Gas-Free Play + EIP-712 On-Chain {TOKEN_SYMBOL} Claim
      </footer>
    </div>
  );
}
