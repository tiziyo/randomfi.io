import { useEffect, useRef } from "react";
import { ExternalLink, HelpCircle, ShieldCheck, Activity, Lock, Zap, X } from "lucide-react";
import { EXPLORER_BASE_URL } from "../config/wagmi";
import { ActivityItem, TIERS, TOKEN_SYMBOL, formatRfi, shortenAddress } from "../types/game";

interface OnchainXrayProps {
  isLiveContract: boolean;
  contractAddress: string;
  tokenAddress: string;
  chainName: string;
  totalPoolRfi: number;
  lastTxHash: string | null;
  activity: ActivityItem[];
}

export function OnchainXray({
  isLiveContract,
  contractAddress,
  tokenAddress,
  chainName,
  totalPoolRfi,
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
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const openGuideModal = () => {
    dialogRef.current?.showModal();
  };

  return (
    <aside className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-400" />
            <h3 className="text-sm font-bold text-white">On-Chain X-Ray</h3>
          </div>
          <button
            type="button"
            onClick={openGuideModal}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-blue-500/50 hover:text-white"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            공정성 원리
          </button>
        </div>

        <dl className="space-y-3 text-xs">
          <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2.5">
            <dt className="text-slate-400">네트워크</dt>
            <dd className="flex items-center gap-1.5 font-semibold text-blue-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {chainName}
            </dd>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2.5">
            <dt className="text-slate-400">게임 컨트랙트 금고</dt>
            <dd className="font-mono-num text-slate-200">
              {isLiveContract ? (
                <a
                  href={`${EXPLORER_BASE_URL}/address/${contractAddress}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-400 underline-offset-2 hover:underline"
                >
                  {shortenAddress(contractAddress)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="text-amber-300">미리보기 모드 (배포 전)</span>
              )}
            </dd>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2.5">
            <dt className="text-slate-400">RFI 토큰 (ERC-20)</dt>
            <dd className="font-mono-num text-slate-200">
              {isLiveContract && tokenAddress ? (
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
                <span className="text-slate-300">Randomfi Token ({TOKEN_SYMBOL})</span>
              )}
            </dd>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2.5">
            <dt className="text-slate-400">현재 에스크로 상금</dt>
            <dd className="font-mono-num font-bold text-emerald-300">
              {formatRfi(totalPoolRfi)} {TOKEN_SYMBOL}
            </dd>
          </div>

          {lastTxHash && (
            <div className="rounded-xl border border-blue-500/25 bg-blue-950/20 px-3 py-2.5">
              <div className="mb-1 text-[11px] text-blue-300">내 최근 트랜잭션 영수증</div>
              {isLiveContract ? (
                <a
                  href={`${EXPLORER_BASE_URL}/tx/${lastTxHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono-num text-xs text-blue-400 hover:underline"
                >
                  {shortenAddress(lastTxHash)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="font-mono-num text-xs text-slate-300">
                  {shortenAddress(lastTxHash)} (시뮬레이션)
                </span>
              )}
            </div>
          )}
        </dl>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] text-slate-400">
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-2">
            <Lock className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
            무료 RFI 참여
          </div>
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-2">
            <Zap className="mx-auto mb-1 h-4 w-4 text-blue-400" />
            2초 블록 확정
          </div>
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-2">
            <ShieldCheck className="mx-auto mb-1 h-4 w-4 text-fuchsia-400" />
            누구나 정산 가능
          </div>
        </div>
      </div>

      {/* Live On-Chain Activity Feed */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
          <Activity className="h-4 w-4 text-emerald-400" />
          최근 블록 기록 피드
        </h3>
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
              Randomfi는 어떻게 블록체인으로 공정함을 보장할까요?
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
              <div className="font-semibold text-blue-300">
                1. 누구나 무료로 받는 자체 ERC-20 토큰 ({TOKEN_SYMBOL})
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                ETH를 걸지 않고 매일 무료 Faucet으로 지급되는 자체 발행 ERC-20 토큰({TOKEN_SYMBOL})으로
                참여합니다. 모든 참가비는 개발자 계좌가 아니라 스마트 컨트랙트 금고에 투명하게 보관됩니다.
              </p>
            </li>
            <li className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-semibold text-emerald-300">
                2. 운영자가 없어도 돌아가는 정산 (Permissionless)
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                라운드 종료 시간이 지나면 전 세계 누구나 <code className="text-slate-200">resolveRound()</code>를
                호출해 난수 추첨을 확정할 수 있습니다. 당첨자가 없으면 상금 풀은 다음 라운드 잭팟으로 자동 이월됩니다.
              </p>
            </li>
            <li className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-semibold text-fuchsia-300">
                3. 당첨 즉시 지갑으로 직접 수령 (Pull-Payment)
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                승인 대기 없이 당첨자는 <code className="text-slate-200">claimReward()</code> 버튼을 누르는
                순간 가중치 비율(Safe 1x / Balanced 3x / Wild 10x)에 따라 {TOKEN_SYMBOL} 토큰을 즉시 수령합니다.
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
