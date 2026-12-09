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
    <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Users className="h-4 w-4 text-blue-400" />
            실시간 온체인 군중 히트맵 (0–99)
          </h3>
          <p className="text-xs text-slate-400">
            사람들이 덜 몰린 빈틈을 노리거나 대세를 따라가 보세요. 막대를 클릭해 바로 선택할 수 있습니다.
          </p>
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${tierMeta.badgeClass}`}>
          선택 범위: {selectedGuess}번 기준 ±{tierMeta.tolerance} (원형 0↔99 연결)
        </span>
      </div>

      {/* 10-bucket crowd bar chart */}
      <div className="grid grid-cols-10 items-end gap-1.5 pt-2 sm:gap-2" role="group" aria-label="구간별 참여자 분포">
        {buckets.map((count, idx) => {
          const start = idx * 10;
          const end = start + 9;
          const center = start + 5;
          const heightPct = Math.max(14, Math.round((count / maxCount) * 100));
          const isCovered = isNumberInTierRange(center, selectedGuess, selectedTier);
          const containsGuess = selectedGuess >= start && selectedGuess <= end;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectBucketCenter(center)}
              title={`${start}~${end} 구간: ${count}명 참여`}
              className="group flex flex-col items-center gap-1.5 focus-visible:outline-none"
            >
              <span className="font-mono-num text-[10px] text-slate-400 group-hover:text-slate-200">
                {count}명
              </span>
              <div className="flex h-20 w-full items-end rounded-lg bg-slate-950/70 p-1 ring-1 ring-slate-800/80 transition group-hover:ring-slate-600">
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-md transition-all duration-300 ${
                    containsGuess
                      ? `${tierMeta.barColor} shadow-sm`
                      : isCovered
                        ? `${tierMeta.barColor} opacity-45`
                        : "bg-slate-700/80 group-hover:bg-slate-600"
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
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-2">
            <span>내 적중 커버리지 시각화 (00 → 99)</span>
            <span className={`font-mono-num rounded-md border px-2 py-0.5 text-xs font-bold ${tierMeta.badgeClass}`}>
              적중 범위: {rangeLabel}
            </span>
          </span>
          <span className="font-mono-num text-slate-300">{tierMeta.chanceLabel}</span>
        </div>
        <div className="grid grid-cols-50 gap-[1px] overflow-hidden rounded-md bg-slate-950 p-1 ring-1 ring-slate-800 sm:grid-cols-100">
          {Array.from({ length: 100 }, (_, n) => {
            const isExact = n === selectedGuess;
            const inRange = isNumberInTierRange(n, selectedGuess, selectedTier);
            return (
              <div
                key={n}
                className={`h-2.5 rounded-[1px] transition-colors ${
                  isExact
                    ? "bg-white"
                    : inRange
                      ? tierMeta.barColor
                      : "bg-slate-800/70"
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
