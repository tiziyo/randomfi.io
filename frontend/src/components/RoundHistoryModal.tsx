import { useEffect, useRef } from "react";
import { Award, CheckCircle2, History, TrendingUp, X } from "lucide-react";
import { TIERS, TOKEN_SYMBOL, TierId, formatRfi } from "../types/game";

export interface PastRoundItem {
  roundId: number;
  startTime: number;
  endTime: number;
  totalPoolRfi: number;
  rolledInRfi: number;
  totalParticipants: number;
  winningNumber: number;
  rolledOver: boolean;
  userEntry: {
    guess: number;
    tier: TierId;
    claimed: boolean;
    dist: number;
    isHit: boolean;
    rewardRfi: number;
  } | null;
}

interface RoundHistoryModalProps {
  open: boolean;
  onClose: () => void;
  rounds: PastRoundItem[];
  loading: boolean;
  isBusy: boolean;
  onClaimRound: (roundId: number) => Promise<void>;
}

function formatDateTime(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function RoundHistoryModal({
  open,
  onClose,
  rounds,
  loading,
  isBusy,
  onClaimRound,
}: RoundHistoryModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="history-modal-title"
      onClose={onClose}
      className="dialog-wide"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h1 id="history-modal-title" className="flex items-center gap-2 text-lg font-bold text-white">
              <History className="h-5 w-5 text-blue-400" />
              과거 회차 추첨 기록
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              종료된 모든 회차의 당첨 숫자와 상금 풀, 내 참여 결과를 확인할 수 있습니다.
            </p>
          </div>
          <form method="dialog">
            <button
              type="submit"
              aria-label="닫기"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-400">과거 회차 기록 불러오는 중...</div>
        ) : rounds.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/50 py-10 text-center text-sm text-slate-400">
            아직 종료된 회차가 없습니다.
          </div>
        ) : (
          <ul className="max-h-[65vh] space-y-2.5 overflow-y-auto pr-1">
            {rounds.map((r) => {
              const entry = r.userEntry;
              const tierMeta = entry ? TIERS[entry.tier] : null;
              return (
                <li
                  key={r.roundId}
                  className="rounded-2xl border border-white/[0.07] bg-slate-950/75 p-3.5 transition hover:border-blue-500/30"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Left: Round # + Ball + Pool */}
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 text-base font-black text-white shadow-md shadow-blue-500/25">
                        {r.winningNumber.toString().padStart(2, "0")}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num text-sm font-extrabold text-white">
                            제 {r.roundId}회
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {formatDateTime(r.endTime)} 종료
                          </span>
                          {r.rolledOver && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                              <TrendingUp className="h-3 w-3" />
                              이월
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          상금 풀{" "}
                          <strong className="font-mono-num text-emerald-300">
                            {formatRfi(r.totalPoolRfi)} {TOKEN_SYMBOL}
                          </strong>{" "}
                          · 참가자 {r.totalParticipants}명
                        </div>
                      </div>
                    </div>

                    {/* Right: User's Entry & Claim */}
                    <div className="flex items-center gap-2">
                      {entry && tierMeta ? (
                        <>
                          <div className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-xs">
                            <span className="text-slate-400">내 선택 </span>
                            <strong className="font-mono-num text-white">
                              #{entry.guess.toString().padStart(2, "0")}
                            </strong>
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({tierMeta.name}, ±{entry.dist})
                            </span>
                          </div>

                          {entry.isHit && !entry.claimed && entry.rewardRfi > 0 ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onClaimRound(r.roundId)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                            >
                              <Award className="h-3.5 w-3.5" />
                              +{formatRfi(entry.rewardRfi)} 받기
                            </button>
                          ) : entry.isHit && entry.claimed ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              당첨 수령
                            </span>
                          ) : (
                            <span className="rounded-lg bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-400">
                              미당첨
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-slate-500">미참여</span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </dialog>
  );
}
