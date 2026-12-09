import { useEffect, useRef } from "react";
import { ExternalLink, ShieldCheck, Smartphone, Wallet, X } from "lucide-react";

interface WalletConnectModalProps {
  open: boolean;
  onClose: () => void;
  hasInjectedProvider: boolean;
  isConnecting: boolean;
  onConnectInjected: () => void;
  onConnectCoinbase: () => void;
}

export function WalletConnectModal({
  open,
  onClose,
  hasInjectedProvider,
  isConnecting,
  onConnectInjected,
  onConnectCoinbase,
}: WalletConnectModalProps) {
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

  const currentHostPath =
    typeof window !== "undefined"
      ? `${window.location.host}${window.location.pathname}`
      : "randomfi.io";
  const metamaskDeepLink = `https://metamask.app.link/dapp/${currentHostPath}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="wallet-modal-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 id="wallet-modal-title" className="flex items-center gap-2 text-lg font-bold text-white">
            <Wallet className="h-5 w-5 text-blue-400" />
            지갑 연결하기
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

        <div className="space-y-2.5">
          {/* 1. Injected Browser Wallet (Desktop MetaMask / MetaMask In-App Browser) */}
          {hasInjectedProvider ? (
            <button
              type="button"
              disabled={isConnecting}
              onClick={() => {
                onClose();
                onConnectInjected();
              }}
              className="flex w-full items-center justify-between rounded-2xl border border-blue-500/40 bg-blue-500/15 p-4 text-left transition hover:bg-blue-500/25 disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-lg">
                  🦊
                </span>
                <div>
                  <div className="text-sm font-extrabold text-white">
                    MetaMask / 브라우저 지갑
                  </div>
                  <div className="text-[11px] text-slate-300">현재 브라우저에 연결된 지갑 바로 사용</div>
                </div>
              </div>
              <span className="rounded-lg bg-blue-500 px-2.5 py-1 text-[11px] font-bold text-white">
                연결
              </span>
            </button>
          ) : (
            /* Mobile Chrome / Safari without window.ethereum -> MetaMask App Deep Link */
            <a
              href={metamaskDeepLink}
              className="flex w-full items-center justify-between rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-left transition hover:bg-amber-500/20"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-lg">
                  🦊
                </span>
                <div>
                  <div className="text-sm font-extrabold text-white">MetaMask 앱에서 열기</div>
                  <div className="text-[11px] text-slate-300">
                    모바일 MetaMask 앱 내 브라우저로 자동 연결
                  </div>
                </div>
              </div>
              <ExternalLink className="h-4 w-4 shrink-0 text-amber-300" />
            </a>
          )}

          {/* 2. Coinbase Smart Wallet (Works directly in Mobile Safari / Chrome via Passkey!) */}
          <button
            type="button"
            disabled={isConnecting}
            onClick={() => {
              onClose();
              onConnectCoinbase();
            }}
            className="flex w-full items-center justify-between rounded-2xl border border-indigo-500/40 bg-indigo-500/15 p-4 text-left transition hover:bg-indigo-500/25 disabled:opacity-60"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/25 text-blue-300">
                <Smartphone className="h-5 w-5" />
              </span>
              <div>
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-white">
                  Coinbase Smart Wallet
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    모바일 추천
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  앱 설치 없이 Safari · Chrome에서 패스키(지문/얼굴)로 즉시 생성
                </div>
              </div>
            </div>
          </button>
        </div>

        <p className="mt-4 flex items-start gap-1.5 rounded-xl border border-white/[0.06] bg-slate-950/60 p-3 text-[11px] leading-relaxed text-slate-400">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>
            모바일 Safari·Chrome 기본 브라우저에서는 MetaMask 확장이 직접 동작하지 않으므로{" "}
            <strong className="text-slate-200">Coinbase Smart Wallet</strong> 또는{" "}
            <strong className="text-slate-200">MetaMask 앱에서 열기</strong>를 이용해 주세요.
          </span>
        </p>
      </div>
    </dialog>
  );
}
