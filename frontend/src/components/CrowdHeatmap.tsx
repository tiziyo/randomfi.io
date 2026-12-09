import { Users } from "lucide-react";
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
  const tierMeta = TIERS[selectedTier];
  const rangeLabel = formatTierRange(selectedGuess, tierMeta.tolerance);

  return (
    <div className="glass-card flex h-full flex-col justify-between gap-5 rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Users className="h-4 w-4 text-blue-400" />
            실시간 온체인 군중 히트맵 (0–99)
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            사람들이 덜 몰린 빈틈을 노리거나 대세를 따라가 보세요. 막대를 클릭해 바로 선택할 수
            있습니다.
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tierMeta.badgeClass}`}
        >
          {selectedGuess.toString().padStart(2, "0")}번 기준 ±{tierMeta.tolerance}
        </span>
      </div>

      {/* 10-bucket crowd bar chart — expands cleanly to match sibling card height */}
      <div
        className="grid flex-1 grid-cols-10 items-end gap-1 pt-2 sm:gap-2"
        role="group"
        aria-label="구간별 참여자 분포"
      >
        {buckets.map((count, idx) => {
          const start = idx * 10;
          const end = start + 9;
          const center = start + 5;
          const heightPct = Math.max(12, Math.round((count / maxCount) * 100));
          const isCovered = isNumberInTierRange(center, selectedGuess, selectedTier);
          const containsGuess = selectedGuess >= start && selectedGuess <= end;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectBucketCenter(center)}
              title={`${start}~${end} 구간: ${count}명 참여`}
              className="group flex h-full flex-col items-center justify-end gap-1.5 focus-visible:outline-none"
            >
              <span className="font-mono-num text-[10px] text-slate-400 group-hover:text-slate-200">
                {count}명
              </span>
              <div className="flex h-36 w-full flex-1 min-h-[120px] items-end rounded-xl bg-slate-950/75 p-1 ring-1 ring-white/[0.06] transition group-hover:ring-blue-400/50">
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-lg transition-all duration-300 ${
                    containsGuess
                      ? `${tierMeta.barColor} shadow-md`
                      : isCovered
                        ? `${tierMeta.barColor} opacity-45`
                        : "bg-slate-700/75 group-hover:bg-slate-600"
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
            <span>내 적중 커버리지 시각화 (00 → 99)</span>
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
                  isExact ? "bg-white" : inRange ? tierMeta.barColor : "bg-slate-800/70"
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
