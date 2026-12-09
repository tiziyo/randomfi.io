import { useEffect, useRef } from "react";
import { ExternalLink, HelpCircle, ShieldCheck, Activity, Lock, Zap, X } from "lucide-react";
import { EXPLORER_BASE_URL } from "../config/wagmi";
import { ActivityItem, TIERS, TOKEN_SYMBOL, formatRfi, shortenAddress } from "../types/game";

interface OnchainXrayProps {
  tokenAddress: string;
  onchainWithdrawEnabled: boolean;
  chainName: string;
  totalPoolRfi: number;
  dbBalance: number;
  walletBalance: number;
  lastTxHash: string | null;
  activity: ActivityItem[];
}

export function OnchainXray({
  tokenAddress,
  onchainWithdrawEnabled,
  chainName,
  totalPoolRfi,
  dbBalance,
  walletBalance,
  lastTxHash,
  activity,
}: OnchainXrayProps) {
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
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-400" />
            <h3 className="text-sm font-bold text-white">하이브리드 잔액 & 온체인 상태</h3>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.showModal()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-blue-500/50 hover:text-white"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            작동 원리
          </button>
        </div>

        <dl className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-950/20 px-3 py-2.5">
            <dt className="text-emerald-300">🎮 Randomfi DB 잔액</dt>
            <dd className="font-mono-num font-bold text-white">
              {formatRfi(dbBalance)} {TOKEN_SYMBOL}
            </dd>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-blue-500/20 bg-blue-950/20 px-3 py-2.5">
            <dt className="text-blue-300">⛓️ 내 지갑 잔액 ({chainName})</dt>
            <dd className="font-mono-num font-bold text-white">
              {formatRfi(walletBalance)} {TOKEN_SYMBOL}
            </dd>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2.5">
            <dt className="text-slate-400">RFI ERC-20 컨트랙트</dt>
            <dd className="font-mono-num text-slate-200">
              {tokenAddress ? (
                <a
                  href={`${EXPLORER_BASE_URL}/token/${tokenAddress}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-400 underline-offset-2 hover:underline"
                >
                  {shortenAddress(tokenAddress)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="text-amber-300">배포 대기 중</span>
              )}
            </dd>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2.5">
            <dt className="text-slate-400">현재 라운드 상금 풀</dt>
            <dd className="font-mono-num font-bold text-emerald-300">
              {formatRfi(totalPoolRfi)} {TOKEN_SYMBOL}
            </dd>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2.5">
            <dt className="text-slate-400">온체인 지갑 출금</dt>
            <dd className="font-semibold">
              {onchainWithdrawEnabled ? (
                <span className="text-emerald-400">활성화 (EIP-712)</span>
              ) : (
                <span className="text-amber-300">컨트랙트 연결 대기</span>
              )}
            </dd>
          </div>

          {lastTxHash && (
            <div className="rounded-xl border border-blue-500/25 bg-blue-950/20 px-3 py-2.5">
              <div className="mb-1 text-[11px] text-blue-300">최근 온체인 출금 영수증</div>
              <a
                href={`${EXPLORER_BASE_URL}/tx/${lastTxHash}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono-num text-xs text-blue-400 hover:underline"
              >
                {shortenAddress(lastTxHash)}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </dl>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] text-slate-400">
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-2">
            <Zap className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
            게임 가스비 0원
          </div>
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-2">
            <ShieldCheck className="mx-auto mb-1 h-4 w-4 text-blue-400" />
            EIP-712 서명 출금
          </div>
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-2">
            <Lock className="mx-auto mb-1 h-4 w-4 text-fuchsia-400" />
            내 지갑 직접 소유
          </div>
        </div>
      </div>

      {/* Live Activity Feed */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
          <Activity className="h-4 w-4 text-emerald-400" />
          최근 참여 피드
        </h3>
        {activity.length === 0 ? (
          <p className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-4 text-center text-xs text-slate-400">
            아직 참여 기록이 없습니다. 첫 번째 참여자가 되어보세요!
          </p>
        ) : (
          <ul className="space-y-2">
            {activity.map((item) => {
              const tier = TIERS[item.tier];
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num font-bold text-white">
                      #{item.guess.toString().padStart(2, "0")}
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
              Randomfi 하이브리드 구조는 어떻게 작동하나요?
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
                지갑 무료 서명 로그인만으로 매일 무료 +100 {TOKEN_SYMBOL}를 받고, 숫자 선택·정산·당첨금
                적립까지 가스비 없이 0.1초 만에 즐길 수 있습니다.
              </p>
            </li>
            <li className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-semibold text-blue-300">
                2. 원할 때만 내 지갑(Base ERC-20)으로 출금
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                모은 {TOKEN_SYMBOL}를 실제 블록체인 지갑으로 옮기고 싶을 때만 [지갑으로 옮기기]를
                누르세요. 서버가 발급한 EIP-712 암호화 바우처로 Base 네트워크에서 즉시 내 지갑으로
                민팅되며, 이때만 소액의 Base 가스비가 발생합니다.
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
