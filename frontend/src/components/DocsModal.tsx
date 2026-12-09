import { useEffect, useRef } from "react";
import { BookOpen, FileText, X } from "lucide-react";
import { TOKEN_SYMBOL } from "../types/game";

export type DocsTab = "guide" | "whitepaper";

interface DocsModalProps {
  open: boolean;
  tab: DocsTab;
  onChangeTab: (tab: DocsTab) => void;
  onClose: () => void;
}

export function DocsModal({ open, tab, onChangeTab, onClose }: DocsModalProps) {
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
      aria-labelledby="docs-modal-title"
      onClose={onClose}
      className="dialog-wide"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeTab("guide")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                tab === "guide"
                  ? "bg-blue-500 text-white shadow-md shadow-blue-500/25"
                  : "border border-slate-700 bg-slate-900 text-slate-300 hover:text-white"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              사용법
            </button>
            <button
              type="button"
              onClick={() => onChangeTab("whitepaper")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                tab === "whitepaper"
                  ? "bg-blue-500 text-white shadow-md shadow-blue-500/25"
                  : "border border-slate-700 bg-slate-900 text-slate-300 hover:text-white"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              백서 (Litepaper)
            </button>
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

        <h1 id="docs-modal-title" className="sr-only">
          {tab === "guide" ? "RandomFi 사용법" : "RandomFi 백서"}
        </h1>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1 text-sm text-slate-300">
          {tab === "guide" ? (
            <>
              <div className="rounded-2xl border border-white/[0.07] bg-slate-950/70 p-4">
                <h2 className="font-bold text-white">1. 지갑 연결 & 무료 서명 로그인 (가스비 0원)</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  MetaMask 등 Base 호환 지갑을 연결하고 <strong>무료 서명 로그인</strong>을 누릅니다.
                  단순 본인 확인용 서명이므로 가스비가 전혀 들지 않으며, ETH가 0원이어도 바로 시작할 수
                  있습니다.
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.07] bg-slate-950/70 p-4">
                <h2 className="font-bold text-white">2. 무료 +100 {TOKEN_SYMBOL} 충전</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  상단 헤더의 <strong>[무료 +100 {TOKEN_SYMBOL}]</strong> 버튼을 눌러 Randomfi DB 잔액을
                  무료로 충전합니다. 1회 참가비는 <strong>10 {TOKEN_SYMBOL}</strong>입니다.
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.07] bg-slate-950/70 p-4">
                <h2 className="font-bold text-white">3. 행운 숫자(00–99) & 배당 티어 선택</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  실시간 군중 히트맵에서 사람들이 덜 몰린 구간을 참고해 숫자를 고르고, 리스크 티어를
                  선택하세요. 00번과 99번은 원형으로 이어져 모든 숫자의 확률이 공평합니다.
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  <li>• <strong>Safe (±20)</strong>: 41% 적중 / 가중치 1x</li>
                  <li>• <strong>Balanced (±8)</strong>: 17% 적중 / 가중치 3x</li>
                  <li>• <strong>Wild (±2)</strong>: 5% 적중 / 가중치 10x 잭팟</li>
                </ul>
              </div>
              <div className="rounded-2xl border border-white/[0.07] bg-slate-950/70 p-4">
                <h2 className="font-bold text-white">4. 추첨 확인 & 내 지갑(Base)으로 출금</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  회차가 마감되면 당첨 숫자가 공개되고, 당첨 시 <strong>[보상 받기]</strong>로 DB 잔액에
                  즉시 적립됩니다. 모은 {TOKEN_SYMBOL}는 상단 <strong>[지갑 · 옮기기]</strong> 버튼으로
                  언제든 실제 Base ERC-20 지갑으로 출금할 수 있습니다.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl border border-blue-500/20 bg-blue-950/20 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
                  RandomFi Litepaper v1.0
                </div>
                <h2 className="mt-1 text-base font-extrabold text-white">
                  누구나 하루 2분으로 블록체인의 소유권과 투명성을 체감하는 데일리 넘버 아레나
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  RandomFi는 복잡한 DeFi 진입장벽과 가스비 부담을 없애기 위해{" "}
                  <strong>하이브리드 Web2.5 아키텍처</strong>를 채택했습니다. 평소 게임 플레이는 가스비
                  0원으로 쾌적하게 즐기고, 획득한 보상({TOKEN_SYMBOL})은 EIP-712 암호화 바우처를 통해
                  Base 네트워크의 실제 ERC-20 토큰으로 언제든 내 지갑에 직접 수령할 수 있습니다.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-slate-950/70 p-4">
                <h3 className="font-bold text-white">1. 게임 메커니즘 & 원형 공정 확률</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  모든 회차는 00~99 정수 공간에서 원형 거리{" "}
                  <code className="text-slate-200">min(|a - b|, 100 - |a - b|)</code>를 사용해 경계
                  편향 없이 완벽히 균일한 확률을 보장합니다. 당첨자들은 선택한 티어의 가중치 비율(
                  <code>1x : 3x : 10x</code>)로 해당 회차 총 상금 풀을 분배받으며, 당첨자가 0명인 회차의
                  상금은 전액 다음 회차 잭팟으로 자동 이월(Rollover)됩니다.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-slate-950/70 p-4">
                <h3 className="font-bold text-white">2. {TOKEN_SYMBOL} ERC-20 토크노믹스 & 하이브리드 브릿지</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  금전적 투입(ETH 베팅)에 따른 규제 리스크를 낮추고 누구나 부담 없이 참여할 수 있도록
                  무료 Faucet으로 지급되는 자체 표준 ERC-20 토큰(<code>RandomfiToken · {TOKEN_SYMBOL}</code>
                  )을 사용합니다. DB에서 지갑으로 출금할 때는 서버가 서명한 EIP-712 바우처(고유 Nonce +
                  15분 만료)를 스마트 컨트랙트가 온체인에서 직접 검증해 발행하므로 이중 출금이 원천
                  차단됩니다.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-slate-950/70 p-4">
                <h3 className="font-bold text-white">3. 스마트 컨트랙트 보안 및 VRF 로드맵</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  온체인 컨트랙트는 OpenZeppelin <code>ReentrancyGuard</code>, <code>SafeERC20</code>,{" "}
                  <code>EIP712</code> 및 O(1) 고정 가스 정산 알고리즘을 적용했습니다. 모든 소스코드는
                  GitHub에 공개되어 있으며, 추후 메인넷 확장 시 <strong>Pyth Entropy VRF</strong>를
                  연동해 완전한 온체인 검증 가능 난수로 고도화할 수 있도록 모듈형 구조를 갖추고 있습니다.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
