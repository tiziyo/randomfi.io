import { useEffect, useRef } from "react";
import { Activity, ExternalLink, HelpCircle, X } from "lucide-react";
import { EXPLORER_BASE_URL } from "../config/wagmi";
import { ActivityItem, TIERS, TOKEN_SYMBOL, shortenAddress } from "../types/game";

interface OnchainXrayProps {
  tokenAddress: string;
  lastTxHash: string | null;
  activity: ActivityItem[];
}

export function OnchainXray({ tokenAddress, lastTxHash, activity }: OnchainXrayProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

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
    <aside className="space-y-4">
      {/* Live Activity Feed */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Activity className="h-4 w-4 text-emerald-400" />
            최근 참여 피드
          </h3>
          <button
            type="button"
            onClick={() => dialogRef.current?.showModal()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-blue-500/50 hover:text-white"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            작동 원리
          </button>
        </div>

        {activity.length === 0 ? (
          <p className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-4 text-center text-xs text-slate-400">
            아직 참여 기록이 없습니다. 첫 번째 참여자가 되어보세요!
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {activity.map((item) => {
              const tier = TIERS[item.tier];
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-[11px] text-slate-500">
                      #{item.roundId}회
                    </span>
                    <span className="font-mono-num font-bold text-white">
                      {item.guess.toString().padStart(2, "0")}번
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}
                    >
                      {tier.name}
                    </span>
                  </div>
                  <span className="font-mono-num text-slate-400">{shortenAddress(item.player)}</span>
                </li>
              );
            })}
          </ul>
        )}

        {(tokenAddress || lastTxHash) && (
          <div className="mt-4 space-y-2 border-t border-slate-800 pt-3 text-xs">
            {tokenAddress && (
              <div className="flex items-center justify-between text-slate-400">
                <span>RFI 토큰 컨트랙트</span>
                <a
                  href={`${EXPLORER_BASE_URL}/token/${tokenAddress}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono-num text-blue-400 hover:underline"
                >
                  {shortenAddress(tokenAddress)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
            {lastTxHash && (
              <div className="flex items-center justify-between text-slate-400">
                <span>최근 출금 영수증</span>
                <a
                  href={`${EXPLORER_BASE_URL}/tx/${lastTxHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono-num text-blue-400 hover:underline"
                >
                  {shortenAddress(lastTxHash)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Native <dialog> modal following Modern Web Guidance */}
      <dialog
        ref={dialogRef}
        aria-labelledby="how-it-works-title"
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h1 id="how-it-works-title" className="text-lg font-bold text-white">
              Randomfi는 어떻게 작동하나요?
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

          <ol className="space-y-3 text-sm text-slate-300">
            <li className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-semibold text-emerald-300">
                1. 평소 게임은 Randomfi DB에서 가스비 0원!
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                지갑 무료 서명 로그인만으로 무료 +100 {TOKEN_SYMBOL}를 받고, 숫자 선택·정산·당첨금
                적립까지 가스비 없이 0.1초 만에 즐길 수 있습니다.
              </p>
            </li>
            <li className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-semibold text-blue-300">
                2. 원할 때만 내 지갑(Base ERC-20)으로 출금
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                모은 {TOKEN_SYMBOL}를 실제 블록체인 지갑으로 옮기고 싶을 때만 상단의 [지갑 · 옮기기]를
                누르세요. EIP-712 암호화 바우처로 Base 네트워크에서 즉시 내 지갑으로 민팅되며, 이때만
                소액의 Base 가스비가 발생합니다.
              </p>
            </li>
            <li className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-semibold text-fuchsia-300">
                3. 이중 출금 차단 & 실패 시 자동 복구
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                각 출금 바우처는 고유한 Nonce와 15분 유효시간을 가집니다. 온체인에서 중복 사용이 원천
                차단되며, 지갑 서명을 취소한 경우 만료 후 DB 잔액으로 안전하게 복구할 수 있습니다.
              </p>
            </li>
          </ol>

          <form method="dialog" className="mt-5 flex justify-end">
            <button
              type="submit"
              autoFocus
              className="rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-400"
            >
              이해했습니다
            </button>
          </form>
        </div>
      </dialog>
    </aside>
  );
}
