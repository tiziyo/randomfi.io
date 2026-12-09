import { useEffect, useRef, useState } from "react";
import { ArrowRightLeft, ExternalLink, RefreshCw, ShieldCheck, Wallet, X } from "lucide-react";
import { EXPLORER_BASE_URL } from "../config/wagmi";
import { TOKEN_SYMBOL, formatRfi, shortenAddress } from "../types/game";

export interface WithdrawalItem {
  nonce: number;
  amount: number;
  amountWei: string;
  deadline: number;
  signature: string;
  status: string;
  txHash: string;
  createdAt: number;
}

interface WithdrawModalProps {
  open: boolean;
  onClose: () => void;
  dbBalance: number;
  walletBalance: number;
  minWithdrawRfi: number;
  onchainWithdrawEnabled: boolean;
  isBusy: boolean;
  withdrawals: WithdrawalItem[];
  onRequestWithdraw: (amount: number) => Promise<void>;
  onRetryWithdraw: (w: WithdrawalItem) => Promise<void>;
  onRefundExpired: (nonce: number) => Promise<void>;
}

export function WithdrawModal({
  open,
  onClose,
  dbBalance,
  walletBalance,
  minWithdrawRfi,
  onchainWithdrawEnabled,
  isBusy,
  withdrawals,
  onRequestWithdraw,
  onRetryWithdraw,
  onRefundExpired,
}: WithdrawModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [amountInput, setAmountInput] = useState<string>(String(minWithdrawRfi));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setAmountInput(String(Math.max(minWithdrawRfi, Math.floor(dbBalance))));
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, dbBalance, minWithdrawRfi]);

  // Fallback for browsers without native closedby="any"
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

  const parsedAmount = Number(amountInput);
  const isValidAmount =
    Number.isFinite(parsedAmount) && parsedAmount >= minWithdrawRfi && parsedAmount <= dbBalance;
  const nowSec = Math.floor(Date.now() / 1000);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="withdraw-modal-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 id="withdraw-modal-title" className="flex items-center gap-2 text-lg font-bold text-white">
            <ArrowRightLeft className="h-5 w-5 text-blue-400" />
            {TOKEN_SYMBOL} 내 지갑으로 옮기기 (Base 온체인)
          </h1>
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

        {/* Dual Balance Summary */}
        <div className="mb-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <div className="text-[11px] text-emerald-300">🎮 Randomfi DB 잔액</div>
            <div className="font-mono-num mt-1 text-lg font-extrabold text-white">
              {formatRfi(dbBalance)} {TOKEN_SYMBOL}
            </div>
            <div className="text-[10px] text-slate-400">게임·무료 수령 (가스비 0원)</div>
          </div>
          <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3">
            <div className="text-[11px] text-blue-300">⛓️ 내 지갑 온체인 잔액</div>
            <div className="font-mono-num mt-1 text-lg font-extrabold text-white">
              {formatRfi(walletBalance)} {TOKEN_SYMBOL}
            </div>
            <div className="text-[10px] text-slate-400">Base ERC-20 실제 토큰</div>
          </div>
        </div>

        {!onchainWithdrawEnabled && (
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            현재 서버에 Base 온체인 <code className="text-amber-100">RandomfiToken</code> 주소가 아직
            연결되지 않았습니다. 테스트넷 컨트랙트 배포 및 <code className="text-amber-100">TOKEN_ADDRESS</code>{" "}
            설정 즉시 실제 지갑 출금이 활성화됩니다.
          </div>
        )}

        {/* Amount Input */}
        <div className="space-y-2">
          <label htmlFor="withdraw-amount" className="block text-xs font-semibold text-slate-300">
            출금할 {TOKEN_SYMBOL} 수량 (최소 {formatRfi(minWithdrawRfi)} {TOKEN_SYMBOL})
          </label>
          <div className="flex gap-2">
            <input
              id="withdraw-amount"
              type="number"
              min={minWithdrawRfi}
              max={dbBalance}
              step="1"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="font-mono-num flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-bold text-white focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setAmountInput(String(Math.floor(dbBalance)))}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 transition hover:border-blue-400 hover:text-white"
            >
              전액
            </button>
          </div>
          <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-blue-400" />
            평소 게임은 가스비 0원이며, 지금 지갑으로 옮길 때만 소액의 Base 네트워크 가스비가 발생합니다.
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy || !isValidAmount || !onchainWithdrawEnabled}
          onClick={() => onRequestWithdraw(parsedAmount)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-500 py-3 text-sm font-extrabold text-white shadow-lg shadow-blue-500/25 transition hover:from-blue-400 hover:to-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Wallet className="h-4 w-4" />
          {isBusy
            ? "EIP-712 바우처 발급 및 온체인 전송 중..."
            : `${isValidAmount ? formatRfi(parsedAmount) : 0} ${TOKEN_SYMBOL} 내 지갑으로 옮기기`}
        </button>

        {/* Recent / Pending Withdrawals */}
        {withdrawals.length > 0 && (
          <div className="mt-5 border-t border-slate-800 pt-4">
            <h2 className="mb-2 text-xs font-bold text-slate-300">최근 온체인 출금 내역</h2>
            <ul className="max-h-40 space-y-2 overflow-y-auto pr-1">
              {withdrawals.map((w) => {
                const isExpired = w.status === "PENDING" && nowSec > w.deadline;
                return (
                  <li
                    key={w.nonce}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono-num font-bold text-white">
                        {formatRfi(w.amount)} {TOKEN_SYMBOL}
                      </span>
                      <span className="ml-2 text-[10px] text-slate-400">#{w.nonce}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {w.status === "CONFIRMED" && w.txHash && (
                        <a
                          href={`${EXPLORER_BASE_URL}/tx/${w.txHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                        >
                          완료 ({shortenAddress(w.txHash)})
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {w.status === "PENDING" && !isExpired && (
                        <button
                          type="button"
                          onClick={() => onRetryWithdraw(w)}
                          disabled={isBusy}
                          className="rounded-md bg-blue-500/20 px-2 py-1 text-[11px] font-semibold text-blue-300 hover:bg-blue-500/30"
                        >
                          지갑 수령 재시도
                        </button>
                      )}
                      {w.status === "PENDING" && isExpired && (
                        <button
                          type="button"
                          onClick={() => onRefundExpired(w.nonce)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30"
                        >
                          <RefreshCw className="h-3 w-3" />
                          만료됨 · DB 복구
                        </button>
                      )}
                      {w.status === "EXPIRED_REFUNDED" && (
                        <span className="text-[11px] text-slate-500">DB 복구 완료</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </dialog>
  );
}
