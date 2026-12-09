import { useEffect, useState } from "react";
import { Award, CheckCircle2, Sparkles, TrendingUp } from "lucide-react";
import {
  PlayerEntryView,
  RoundView,
  TIERS,
  TOKEN_SYMBOL,
  formatRfi,
  getCircularDistance,
} from "../types/game";

interface YesterdayRevealCardProps {
  round: RoundView;
  entry: PlayerEntryView | null;
  rewardRfi: number;
  isBusy: boolean;
  onClaim: () => Promise<void>;
}

export function YesterdayRevealCard({
  round,
  entry,
  rewardRfi,
  isBusy,
  onClaim,
}: YesterdayRevealCardProps) {
  const [revealed, setRevealed] = useState(false);
  const [rollingNum, setRollingNum] = useState<number>(0);
  const [isRolling, setIsRolling] = useState(false);

  useEffect(() => {
    setRevealed(false);
    setIsRolling(false);
  }, [round.roundId]);

  const handleReveal = () => {
    if (isRolling || revealed) return;
    setIsRolling(true);
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      setRollingNum(Math.floor(Math.random() * 100));
      if (ticks >= 14) {
        window.clearInterval(timer);
        setRollingNum(round.winningNumber);
        setIsRolling(false);
        setRevealed(true);
      }
    }, 55);
  };

  if (!round.resolved) return null;

  const dist = entry ? getCircularDistance(entry.guess, round.winningNumber) : null;
  const tierMeta = entry ? TIERS[entry.tier] : null;
  const isHit = entry && dist !== null && tierMeta ? dist <= tierMeta.tolerance : false;

  return (
    <section
      aria-label="이전 라운드 결과"
      className="relative overflow-hidden rounded-2xl border border-blue-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/40 p-5 shadow-lg shadow-blue-950/30"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-300">
            <Sparkles className="h-3.5 w-3.5" />
            Round #{round.roundId} 결과 확정
          </div>
          <h2 className="text-lg font-bold text-white">
            {revealed
              ? round.rolledOver
                ? "당첨자 없음 — 상금 전액 다음 라운드 이월!"
                : isHit
                  ? "축하합니다! 온체인 적중에 성공했습니다 🎉"
                  : entry
                    ? "아쉽게 빗나갔습니다 — 오늘 라운드에 다시 도전해 보세요"
                    : `Round #${round.roundId} 당첨 숫자가 공개되었습니다`
              : "어제 라운드의 행운 숫자가 블록체인에서 확정되었습니다"}
          </h2>
          <p className="text-sm text-slate-400">
            총 상금 풀{" "}
            <span className="font-mono-num font-semibold text-slate-200">
              {formatRfi(round.totalPoolRfi)} {TOKEN_SYMBOL}
            </span>{" "}
            · 참여자 {round.totalParticipants}명
            {entry && tierMeta && (
              <>
                {" "}
                · 내 선택:{" "}
                <span className="font-mono-num font-semibold text-blue-300">
                  #{entry.guess} ({tierMeta.name})
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!revealed ? (
            <button
              type="button"
              onClick={handleReveal}
              disabled={isRolling}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-400 active:scale-[0.98] disabled:opacity-70"
            >
              <Sparkles className="h-4 w-4" />
              {isRolling
                ? `추첨 확인 중... ${rollingNum.toString().padStart(2, "0")}`
                : "어제 결과 열기"}
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-2.5">
                <span className="text-xs font-medium text-slate-400">당첨 숫자</span>
                <span className="font-mono-num text-2xl font-extrabold text-blue-400">
                  {round.winningNumber.toString().padStart(2, "0")}
                </span>
                {entry && dist !== null && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                      isHit ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    차이 ±{dist}
                  </span>
                )}
              </div>

              {isHit && entry && !entry.claimed && rewardRfi > 0 && (
                <button
                  type="button"
                  onClick={onClaim}
                  disabled={isBusy}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60"
                >
                  <Award className="h-4 w-4" />
                  {isBusy
                    ? "수령 처리 중..."
                    : `보상 받기 (${formatRfi(rewardRfi)} ${TOKEN_SYMBOL})`}
                </button>
              )}

              {isHit && entry?.claimed && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  보상 수령 완료
                </span>
              )}

              {round.rolledOver && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-semibold text-amber-300">
                  <TrendingUp className="h-4 w-4" />
                  이월 잭팟 발동!
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
