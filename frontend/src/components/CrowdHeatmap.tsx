import { Flame, Gem, Users } from "lucide-react";
import { TIERS, TierId, formatTierRange, isNumberInTierRange } from "../types/game";

interface CrowdHeatmapProps {
  buckets: number[];
  selectedGuess: number;
  selectedTier: TierId;
  onSelectBucketCenter: (num: number) => void;
}

export function CrowdHeatmap({
  buckets,
  selectedGuess,
  selectedTier,
  onSelectBucketCenter,
}: CrowdHeatmapProps) {
  const maxCount = Math.max(1, ...buckets);
  const totalCount = buckets.reduce((a, b) => a + b, 0);
  const hotIdx = totalCount > 0 ? buckets.indexOf(Math.max(...buckets)) : -1;
  const minVal = Math.min(...buckets);
  const gemIdx = totalCount > 0 ? buckets.indexOf(minVal) : -1;

  const tierMeta = TIERS[selectedTier];
  const rangeLabel = formatTierRange(selectedGuess, tierMeta.tolerance);

  return (
    <div className="glass-card flex h-full flex-col justify-between gap-5 rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Users className="h-4 w-4 text-cyan-400" />
            실시간 군중 히트맵 (0–99)
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            <span className="text-amber-300">🔥 인기 구간</span>을 피해서{" "}
            <span className="text-cyan-300">💎 빈틈</span>을 노리면 독식 확률 UP! 막대를 눌러 바로
            선택하세요.
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tierMeta.badgeClass}`}
        >
          {selectedGuess.toString().padStart(2, "0")}번 기준 ±{tierMeta.tolerance}
        </span>
      </div>

      {/* 10-bucket crowd bar chart */}
      <div
        className="grid flex-1 grid-cols-10 items-end gap-1 pt-4 sm:gap-2"
        role="group"
        aria-label="구간별 참여자 분포"
      >
        {buckets.map((count, idx) => {
          const start = idx * 10;
          const end = start + 9;
          const center = start + 5;
          const heightPct = Math.max(14, Math.round((count / maxCount) * 100));
          const isCovered = isNumberInTierRange(center, selectedGuess, selectedTier);
          const containsGuess = selectedGuess >= start && selectedGuess <= end;
          const isHot = idx === hotIdx && count > 0;
          const isGem = idx === gemIdx && idx !== hotIdx && totalCount > 0;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectBucketCenter(center)}
              title={`${start}~${end} 구간: ${count}명 참여`}
              className="group relative flex h-full flex-col items-center justify-end gap-1.5 focus-visible:outline-none"
            >
              {/* HOT or GEM mini floating pill */}
              <span className="flex h-4 items-center justify-center">
                {isHot ? (
                  <span
                    title="가장 많이 몰린 인기 구간"
                    className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300 ring-1 ring-amber-400/40"
                  >
                    <Flame className="h-2.5 w-2.5" />
                  </span>
                ) : isGem ? (
                  <span
                    title="가장 덜 몰린 빈틈 구간"
                    className="inline-flex items-center gap-0.5 rounded-full bg-cyan-500/20 px-1 text-[9px] font-bold text-cyan-300 ring-1 ring-cyan-400/40"
                  >
                    <Gem className="h-2.5 w-2.5" />
                  </span>
                ) : null}
              </span>

              <span className="font-mono-num text-[10px] text-slate-400 group-hover:text-white">
                {count}명
              </span>

              <div className="flex h-36 w-full flex-1 min-h-[115px] items-end rounded-xl bg-slate-950/75 p-1 ring-1 ring-white/[0.06] transition duration-200 group-hover:-translate-y-0.5 group-hover:ring-cyan-400/50">
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-lg transition-all duration-300 ${
                    containsGuess
                      ? `${tierMeta.barColor} shadow-lg`
                      : isCovered
                        ? `${tierMeta.barColor} opacity-45`
                        : "bg-slate-700/75 group-hover:bg-slate-500"
                  }`}
                />
              </div>

              <span
                className={`font-mono-num text-[9px] tracking-tight sm:text-[10px] ${
                  containsGuess ? "font-bold text-white" : "text-slate-500"
                }`}
              >
                {start}~{end}
              </span>
            </button>
          );
        })}
      </div>

      {/* Fine-grained 100-cell circular coverage strip */}
      <div className="space-y-2 border-t border-white/[0.06] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="flex flex-wrap items-center gap-2">
            <span>적중 커버리지 (00 → 99)</span>
            <span
              className={`font-mono-num rounded-md border px-2 py-0.5 text-xs font-bold ${tierMeta.badgeClass}`}
            >
              적중 범위: {rangeLabel}
            </span>
          </span>
          <span className="font-mono-num font-semibold text-slate-300">{tierMeta.chanceLabel}</span>
        </div>
        <div className="grid grid-cols-50 gap-[1px] overflow-hidden rounded-lg bg-slate-950 p-1 ring-1 ring-white/[0.06] sm:grid-cols-100">
          {Array.from({ length: 100 }, (_, n) => {
            const isExact = n === selectedGuess;
            const inRange = isNumberInTierRange(n, selectedGuess, selectedTier);
            return (
              <div
                key={n}
                className={`h-3 rounded-[1px] transition-colors ${
                  isExact ? "bg-white shadow-sm" : inRange ? tierMeta.barColor : "bg-slate-800/70"
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
