import { useEffect, useRef } from "react";
import { Download, Image as ImageIcon, X } from "lucide-react";

interface BrandKitModalProps {
  open: boolean;
  onClose: () => void;
}

const BRAND_ASSETS = [
  {
    name: "randomfi-logo-32.png",
    size: "32 × 32 px",
    usage: "Favicon · 브라우저 탭 아이콘",
    href: "/brand/randomfi-logo-32.png",
  },
  {
    name: "randomfi-logo-64.png",
    size: "64 × 64 px",
    usage: "ERC-20 토큰 아이콘 · 미니 배지",
    href: "/brand/randomfi-logo-64.png",
  },
  {
    name: "randomfi-logo-180.png",
    size: "180 × 180 px",
    usage: "Apple Touch Icon (iOS 홈화면)",
    href: "/brand/randomfi-logo-180.png",
  },
  {
    name: "randomfi-logo-192.png",
    size: "192 × 192 px",
    usage: "Android / PWA 앱 아이콘",
    href: "/brand/randomfi-logo-192.png",
  },
  {
    name: "randomfi-logo-512.png",
    size: "512 × 512 px",
    usage: "SNS 프로필 · 스토어 아이콘",
    href: "/brand/randomfi-logo-512.png",
  },
  {
    name: "randomfi-logo-1024.png",
    size: "1024 × 1024 px",
    usage: "고해상도 마스터 원본 (PNG)",
    href: "/brand/randomfi-logo-1024.png",
  },
  {
    name: "randomfi-og-1200x630.png",
    size: "1200 × 630 px",
    usage: "SNS 공유 배너 (X / 카카오톡 / OG)",
    href: "/brand/randomfi-og-1200x630.png",
  },
];

export function BrandKitModal({ open, onClose }: BrandKitModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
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
      aria-labelledby="brand-kit-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 id="brand-kit-title" className="flex items-center gap-2 text-lg font-bold text-white">
            <ImageIcon className="h-5 w-5 text-blue-400" />
            RandomFi 브랜드 로고 다운로드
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

        {/* Preview Strip */}
        <div className="mb-4 flex items-center gap-4 rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
          <img
            src="/brand/randomfi-logo-192.png"
            alt="RandomFi Logo Preview"
            className="h-20 w-20 shrink-0 rounded-2xl ring-1 ring-blue-400/30"
          />
          <div className="space-y-1">
            <div className="text-base font-extrabold text-white">RandomFi Official Emblem</div>
            <p className="text-xs leading-relaxed text-slate-400">
              파비콘, 토큰 아이콘, 모바일 앱, SNS 공유 배너(OG)까지 많이 쓰이는 표준 PNG 사이즈를 바로
              다운로드할 수 있습니다.
            </p>
          </div>
        </div>

        {/* Download List */}
        <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {BRAND_ASSETS.map((asset) => (
            <li
              key={asset.name}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
            >
              <div>
                <div className="font-mono-num text-xs font-bold text-white">{asset.size}</div>
                <div className="text-[11px] text-slate-400">{asset.usage}</div>
              </div>
              <a
                href={asset.href}
                download={asset.name}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-500/20 px-3 py-1.5 text-xs font-bold text-blue-300 ring-1 ring-blue-500/40 transition hover:bg-blue-500 hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                PNG
              </a>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
