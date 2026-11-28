import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// 사진을 화면 가득 크게 띄우는 확대 팝업.
// - 사진을 한 번 누르면 확대, 확대한 상태에서 드래그(터치는 밀기)하면 보고 싶은 부분으로 옮겨 볼 수 있고, 다시 누르면 원래대로
// - 바깥(어두운 곳)을 누르거나 ✕ / Esc 로 닫고, 여러 장이면 ‹ › 로 넘김
// - document.body 에 직접 그려서(portal) 페이지 안의 다른 버튼·요소에 절대 가려지지 않음
type Props = {
  images: { src: string; alt: string }[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
};

export default function ImageLightbox({ images, index, onIndexChange, onClose }: Props) {
  const count = images.length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') onIndexChange((index - 1 + count) % count);
      else if (e.key === 'ArrowRight') onIndexChange((index + 1) % count);
    };
    window.addEventListener('keydown', onKey);
    // 팝업이 떠 있는 동안 뒤 화면이 스크롤되지 않게 고정
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [index, count, onClose, onIndexChange]);

  const img = images[index];
  if (!img) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={img.alt}
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/92 p-4"
      onClick={onClose}
    >
      <button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-2xl text-white"
      >
        ✕
      </button>

      {/* key=index: 사진을 넘기면 확대 상태가 처음(맞춤)으로 돌아감 */}
      <ZoomPane key={index} src={img.src} alt={img.alt} />

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="이전 사진"
            onClick={(e) => {
              e.stopPropagation();
              onIndexChange((index - 1 + count) % count);
            }}
            className="absolute left-2 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-2xl text-white"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="다음 사진"
            onClick={(e) => {
              e.stopPropagation();
              onIndexChange((index + 1) % count);
            }}
            className="absolute right-2 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-2xl text-white"
          >
            ›
          </button>
          <span className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 text-sm text-white/80">
            {index + 1} / {count}
          </span>
        </>
      )}
    </div>,
    document.body,
  );
}

function ZoomPane({ src, alt }: { src: string; alt: string }) {
  const [zoomed, setZoomed] = useState(false);
  const paneRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ down: false, moved: false, x: 0, y: 0, left: 0, top: 0 });

  const toggle = () => {
    const next = !zoomed;
    setZoomed(next);
    // 확대하면 사진 가운데부터 보여주고, 줄이면 맞춤 상태
    requestAnimationFrame(() => {
      const el = paneRef.current;
      if (!el) return;
      el.scrollLeft = next ? (el.scrollWidth - el.clientWidth) / 2 : 0;
      el.scrollTop = next ? (el.scrollHeight - el.clientHeight) / 2 : 0;
    });
  };

  return (
    <div
      ref={paneRef}
      onClick={(e) => {
        e.stopPropagation();
        if (!drag.current.moved) toggle();
      }}
      onPointerDown={(e) => {
        const el = paneRef.current;
        if (!el || e.pointerType !== 'mouse') return; // 터치는 브라우저 기본 스크롤로 움직임
        drag.current = { down: true, moved: false, x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        const el = paneRef.current;
        if (!d.down || !el || !zoomed) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
        el.scrollLeft = d.left - dx;
        el.scrollTop = d.top - dy;
      }}
      onPointerUp={() => {
        drag.current.down = false;
      }}
      onPointerLeave={() => {
        drag.current.down = false;
      }}
      className={`h-[82vh] w-[min(92vw,460px)] overflow-auto rounded-lg [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
        zoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
      }`}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className={
          zoomed
            ? 'block h-auto w-[260%] max-w-none select-none'
            : 'block h-full w-full select-none object-contain'
        }
      />
    </div>
  );
}
