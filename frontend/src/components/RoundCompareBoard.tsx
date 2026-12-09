import { Award, CheckCircle2, Clock, History, Sparkles, TrendingUp } from "lucide-react";
import {
  PlayerEntryView,
  RoundView,
  TIERS,
  TOKEN_SYMBOL,
  formatRfi,
  getCircularDistance,
} from "../types/game";

interface RoundCompareBoardProps {
  previousRound: RoundView | null;
  previousEntry: PlayerEntryView | null;
  previousRewardRfi: number;
  currentRound: RoundView;
  currentEntry: PlayerEntryView | null;
  secondsLeft: number;
  canResolve: boolean;
  isBusy: boolean;
  onClaimPrevious: () => Promise<void>;
  onResolveCurrent: () => Promise<void>;
  onOpenHistory: () => void;
}

function formatCountdown(secondsLeft: number): string {
  if (secondsLeft <= 0) return "00:00:00";
  const h = Math.floor(secondsLeft / 3600);
  const m = Math.floor((secondsLeft % 3600) / 60);
  const s = secondsLeft % 60;
  return [h, m, s].map((v) => v.toString().padStart(2, "0")).join(":");
}

function formatLocalTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function RoundCompareBoard({
  previousRound,
  previousEntry,
  previousRewardRfi,
  currentRound,
  currentEntry,
  secondsLeft,
  canResolve,
  isBusy,
  onClaimPrevious,
  onResolveCurrent,
  onOpenHistory,
}: RoundCompareBoardProps) {
  const prevDist =
    previousRound && previousEntry
      ? getCircularDistance(previousEntry.guess, previousRound.winningNumber)
      : null;
  const prevTierMeta = previousEntry ? TIERS[previousEntry.tier] : null;
  const prevIsHit =
    Boolean(previousRound?.resolved && previousEntry && prevDist !== null && prevTierMeta) &&
    prevDist! <= prevTierMeta!.tolerance;

  const totalDuration = Math.max(1, currentRound.endTime - currentRound.startTime);
  const elapsedPct = Math.min(100, Math.max(0, ((totalDuration - secondsLeft) / totalDuration) * 100));

  return (
    <section aria-label="이전 회차 및 현재 진행 중 회차 현황" className="space-y-3">
      {/* Row 1: Previous Completed Round */}
      <div className="glass-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-300">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-slate-800/80 px-2.5 py-0.5 text-[11px] text-slate-200">
              <Sparkles className="h-3 w-3 text-blue-400" />
              이전 회차 결과
            </span>
            {previousRound?.rolledOver && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                <TrendingUp className="h-3 w-3" />
                이월 잭팟 발생
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-800/70 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-blue-400/50 hover:text-white"
          >
            <History className="h-3.5 w-3.5 text-blue-400" />
            전체 과거 회차 보기
          </button>
        </div>

        {previousRound && previousRound.resolved ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {/* 1. 회차수 */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
              <div className="text-[11px] text-slate-400">회차수</div>
              <div className="font-mono-num mt-1 text-xl font-extrabold text-slate-200">
                제 {previousRound.roundId}회
              </div>
            </div>

            {/* 2. 누적 상금 풀 */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
              <div className="text-[11px] text-slate-400">누적 상금 풀</div>
              <div className="font-mono-num mt-1 text-lg font-extrabold text-slate-100">
                {formatRfi(previousRound.totalPoolRfi)}{" "}
                <span className="text-xs font-semibold text-slate-400">{TOKEN_SYMBOL}</span>
              </div>
            </div>

            {/* 3. 참가자 수 */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
              <div className="text-[11px] text-slate-400">참가자 수</div>
              <div className="font-mono-num mt-1 text-lg font-extrabold text-slate-100">
                {previousRound.totalParticipants}
                <span className="ml-0.5 text-xs font-medium text-slate-400">명</span>
              </div>
            </div>

            {/* 4. 당첨 숫자 */}
            <div className="rounded-xl border border-blue-500/30 bg-blue-950/30 p-3">
              <div className="text-[11px] text-blue-300">당첨 숫자</div>
              <div className="mt-1 flex items-center gap-2">
                <span className="lotto-ball lotto-ball-blue h-10 w-10 text-base">
                  {previousRound.winningNumber.toString().padStart(2, "0")}
                </span>
                {prevDist !== null && (
                  <span className="text-[11px] font-semibold text-slate-300">차이 ±{prevDist}</span>
                )}
              </div>
            </div>

            {/* 5. 내 선택 */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
              <div className="text-[11px] text-slate-400">내 선택</div>
              {previousEntry && prevTierMeta ? (
                <div className="mt-1">
                  <span className="font-mono-num text-lg font-extrabold text-white">
                    #{previousEntry.guess.toString().padStart(2, "0")}
                  </span>
                  <span
                    className={`ml-1.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${prevTierMeta.badgeClass}`}
                  >
                    {prevTierMeta.name}
                  </span>
                </div>
              ) : (
                <div className="mt-1 text-sm font-semibold text-slate-500">미참여</div>
              )}
            </div>

            {/* 6. 당첨 결과 */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
              <div className="text-[11px] text-slate-400">당첨 결과</div>
              <div className="mt-1">
                {prevIsHit && previousEntry && !previousEntry.claimed && previousRewardRfi > 0 ? (
                  <button
                    type="button"
                    onClick={onClaimPrevious}
                    disabled={isBusy}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-extrabold text-slate-950 shadow shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <Award className="h-3.5 w-3.5 shrink-0" />
                    {isBusy ? "처리 중..." : `당첨! +${formatRfi(previousRewardRfi)} 받기`}
                  </button>
                ) : prevIsHit && previousEntry?.claimed ? (
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    당첨 · 수령 완료
                  </span>
                ) : previousEntry ? (
                  <span className="text-sm font-bold text-slate-400">미당첨</span>
                ) : previousRound.rolledOver ? (
                  <span className="text-xs font-bold text-amber-300">당첨자 없음 (이월)</span>
                ) : (
                  <span className="text-sm font-semibold text-slate-500">미참여</span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-3 text-xs text-slate-400">
            아직 종료된 이전 회차가 없습니다. 첫 번째{" "}
            <strong className="text-slate-200">제 {currentRound.roundId}회</strong>가 진행 중입니다!
          </div>
        )}
      </div>

      {/* Row 2: Current Active Round (Identical 6-column Lottery Layout) */}
      <div className="glass-card-active rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-200">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              현재 진행 중
            </span>
            {currentRound.rolledInRfi > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                +{formatRfi(currentRound.rolledInRfi)} {TOKEN_SYMBOL} 이월 잭팟 포함!
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-300">
            <Clock className="h-3.5 w-3.5" />
            {canResolve ? (
              <span className="text-amber-300">
                추첨 시간 도달 — 정산 시 제 {currentRound.roundId + 1}회 즉시 시작
              </span>
            ) : (
              <span>
                다음 <strong className="text-white">제 {currentRound.roundId + 1}회</strong> 시작까지{" "}
                <span className="font-mono-num text-white">{formatCountdown(secondsLeft)}</span>
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {/* 1. 회차수 */}
          <div className="rounded-xl border border-blue-500/25 bg-slate-950/70 p-3">
            <div className="text-[11px] text-blue-300">회차수</div>
            <div className="font-mono-num mt-1 text-xl font-extrabold text-white">
              제 {currentRound.roundId}회
            </div>
          </div>

          {/* 2. 누적 상금 풀 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[11px] text-slate-400">누적 상금 풀</div>
            <div className="font-mono-num mt-1 text-lg font-extrabold">
              <span className="text-jackpot">{formatRfi(currentRound.totalPoolRfi)}</span>{" "}
              <span className="text-xs font-semibold text-slate-400">{TOKEN_SYMBOL}</span>
            </div>
          </div>

          {/* 3. 참가자 수 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[11px] text-slate-400">참가자 수</div>
            <div className="font-mono-num mt-1 text-lg font-extrabold text-white">
              {currentRound.totalParticipants}
              <span className="ml-0.5 text-xs font-medium text-slate-400">명</span>
            </div>
          </div>

          {/* 4. 당첨 숫자 (추첨 대기) */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[11px] text-slate-400">당첨 숫자</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="lotto-ball lotto-ball-mystery h-10 w-10 text-base">?</span>
              <span className="text-[11px] text-slate-300">
                {canResolve ? "추첨 가능!" : "추첨 대기"}
              </span>
            </div>
          </div>

          {/* 5. 내 선택 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[11px] text-slate-400">내 선택</div>
            {currentEntry ? (
              <div className="mt-1">
                <span className="font-mono-num text-lg font-extrabold text-blue-300">
                  #{currentEntry.guess.toString().padStart(2, "0")}
                </span>
                <span
                  className={`ml-1.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${TIERS[currentEntry.tier].badgeClass}`}
                >
                  {TIERS[currentEntry.tier].name}
                </span>
              </div>
            ) : (
              <div className="mt-1 text-xs font-semibold text-amber-300">아래에서 선택</div>
            )}
          </div>

          {/* 6. 진행 상태 / 다음 회차 카운트다운 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[11px] text-slate-400">
              {canResolve ? "추첨 실행" : `제 ${currentRound.roundId + 1}회 시작까지`}
            </div>
            <div className="mt-1">
              {canResolve ? (
                <button
                  type="button"
                  onClick={onResolveCurrent}
                  disabled={isBusy}
                  className="w-full rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-extrabold text-slate-950 shadow shadow-amber-500/25 transition hover:bg-amber-400 disabled:opacity-60"
                >
                  {isBusy ? "정산 중..." : "지금 추첨하기"}
                </button>
              ) : (
                <div className="space-y-1.5">
                  <div
                    className={`font-mono-num text-base font-extrabold ${
                      secondsLeft <= 60 ? "animate-pulse text-amber-300" : "text-blue-300"
                    }`}
                  >
                    {formatCountdown(secondsLeft)}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      style={{ width: `${elapsedPct}%` }}
                      className={`h-full rounded-full transition-all duration-1000 ${
                        secondsLeft <= 60
                          ? "bg-gradient-to-r from-amber-400 to-rose-500"
                          : "bg-gradient-to-r from-blue-500 to-emerald-400"
                      }`}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Upcoming Next Round (Identical 6-column Lottery Layout) */}
      <div className="rounded-2xl border border-dashed border-slate-700/80 bg-slate-900/50 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-300">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
              <Clock className="h-3 w-3" />
              다음 회차 예정
            </span>
          </div>
          <span className="text-xs text-slate-400">
            예상 시작 시각:{" "}
            <strong className="font-mono-num text-slate-200">
              {formatLocalTime(currentRound.endTime)}
            </strong>{" "}
            ({canResolve ? "현재 회차 추첨 즉시 시작" : `${formatCountdown(secondsLeft)} 후`})
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {/* 1. 회차수 */}
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
            <div className="text-[11px] text-slate-500">회차수</div>
            <div className="font-mono-num mt-1 text-xl font-extrabold text-slate-300">
              제 {currentRound.roundId + 1}회
            </div>
          </div>

          {/* 2. 누적 상금 풀 */}
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
            <div className="text-[11px] text-slate-500">누적 상금 풀</div>
            <div className="font-mono-num mt-1 text-lg font-extrabold text-slate-400">
              0 <span className="text-xs font-semibold text-slate-500">{TOKEN_SYMBOL}</span>
            </div>
          </div>

          {/* 3. 참가자 수 */}
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
            <div className="text-[11px] text-slate-500">참가자 수</div>
            <div className="font-mono-num mt-1 text-lg font-extrabold text-slate-400">
              0<span className="ml-0.5 text-xs font-medium text-slate-500">명</span>
            </div>
          </div>

          {/* 4. 당첨 숫자 */}
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
            <div className="text-[11px] text-slate-500">당첨 숫자</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="font-mono-num inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-base font-black text-slate-500">
                ?
              </span>
              <span className="text-[11px] text-slate-500">오픈 전</span>
            </div>
          </div>

          {/* 5. 내 선택 */}
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
            <div className="text-[11px] text-slate-500">내 선택</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">오픈 후 참여 가능</div>
          </div>

          {/* 6. 예상 시작 시간 */}
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-950/20 p-3">
            <div className="text-[11px] text-indigo-300">예상 시작 시간</div>
            <div className="font-mono-num mt-1 text-base font-extrabold text-indigo-200">
              {formatLocalTime(currentRound.endTime)}
            </div>
            <div className="text-[10px] text-slate-400">
              {canResolve ? "추첨 완료 시 즉시 시작" : `${formatCountdown(secondsLeft)} 남음`}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
