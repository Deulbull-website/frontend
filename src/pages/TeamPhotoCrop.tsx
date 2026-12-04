import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const OUTPUT_SIZE = 768;
const MAX_PREVIEW_SIZE = 2048;

async function readJpegSize(file: File) {
  const bytes = new DataView(await file.arrayBuffer());
  if (bytes.byteLength < 2 || bytes.getUint16(0) !== 0xffd8) return;

  // JPEG frame headers give the dimensions without decoding any pixels.
  let offset = 2;
  while (offset < bytes.byteLength && bytes.getUint8(offset++) === 0xff) {
    while (offset < bytes.byteLength && bytes.getUint8(offset) === 0xff) offset++;
    if (offset + 3 > bytes.byteLength) return;
    const marker = bytes.getUint8(offset++);
    if (marker === 0xda || marker === 0xd9) return;
    const length = bytes.getUint16(offset);
    if (length < 2 || offset + length > bytes.byteLength) return;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame && length >= 8) {
      const height = bytes.getUint16(offset + 3);
      const width = bytes.getUint16(offset + 5);
      if (width && height) return { width, height };
      return;
    }
    offset += length;
  }
}

export default function TeamPhotoCrop({ file, label, shape, onCancel, onApply, onDiagnostic }: {
  file: File;
  label: string;
  shape: 'square' | 'circle';
  onCancel: () => void;
  onApply: (file: File) => void;
  onDiagnostic?: (message: string) => void;
}) {
  const cropRef = useRef<HTMLElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [ratio, setRatio] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [localError, setLocalError] = useState('');
  const width = Math.max(1, ratio) * zoom;
  const height = Math.max(1, 1 / (ratio || 1)) * zoom;
  const offsetX = Math.min((width - 1) / 2, Math.max((1 - width) / 2, position.x));
  const offsetY = Math.min((height - 1) / 2, Math.max((1 - height) / 2, position.y));
  const left = (1 - width) / 2 + offsetX;
  const top = (1 - height) / 2 + offsetY;
  useLayoutEffect(() => {
    cropRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    const source = new Image();
    let url: string | undefined;
    let active = true;
    function releaseSource() {
      source.onload = null;
      source.onerror = null;
      source.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
      url = undefined;
    }
    function reportError() {
      setLocalError('사진을 읽을 수 없어요. 다른 사진을 선택해 주세요.');
      onDiagnostic?.('사진 미리보기 준비 실패');
    }
    function drawPreview(canvas: HTMLCanvasElement, image: CanvasImageSource, width: number, height: number) {
      const scale = Math.min(1, MAX_PREVIEW_SIZE / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('사진 미리보기를 만들 수 없어요.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      setRatio(canvas.width / canvas.height);
      onDiagnostic?.(`조정용 미리보기 · ${canvas.width} × ${canvas.height}`);
    }
    source.onerror = () => {
      reportError();
      releaseSource();
    };
    source.onload = () => {
      const { naturalWidth, naturalHeight } = source;
      onDiagnostic?.(`사진 로드 성공 · ${naturalWidth} × ${naturalHeight}`);
      try {
        drawPreview(preview, source, naturalWidth, naturalHeight);
      } catch {
        reportError();
      } finally {
        releaseSource();
      }
    };
    async function preparePreview(canvas: HTMLCanvasElement) {
      if (file.type === 'image/jpeg' && typeof createImageBitmap === 'function') {
        const size = await readJpegSize(file).catch(() => undefined);
        if (!active) return;
        if (size && Math.max(size.width, size.height) > MAX_PREVIEW_SIZE) {
          // Use a single dimension so the browser preserves aspect ratio even with EXIF rotation.
          const resizeWidth = Math.max(1, Math.floor(MAX_PREVIEW_SIZE * Math.min(size.width, size.height) / Math.max(size.width, size.height)));
          onDiagnostic?.(`JPEG 축소 디코딩 요청 · ${size.width} × ${size.height}`);
          const bitmap = await createImageBitmap(file, { resizeWidth }).catch(() => undefined);
          if (bitmap) {
            try {
              if (active) drawPreview(canvas, bitmap, bitmap.width, bitmap.height);
            } finally {
              bitmap.close();
            }
            return;
          }
          if (active) onDiagnostic?.('축소 디코딩 실패 · 기본 미리보기 사용');
        }
      }
      if (!active) return;
      url = URL.createObjectURL(file);
      source.src = url;
    }
    void preparePreview(preview).catch(() => { if (active) reportError(); });
    return () => {
      active = false;
      releaseSource();
    };
  }, [file, onDiagnostic]);

  function changeZoom(value: number) {
    setPosition({ x: offsetX, y: offsetY });
    setZoom(Math.min(3, Math.max(1, value)));
  }

  function finish() {
    const preview = previewRef.current;
    if (!preview || !ratio) return;
    setLocalError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = OUTPUT_SIZE;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('이 브라우저에서 사진을 조절할 수 없어요.');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      context.drawImage(preview, left * OUTPUT_SIZE, top * OUTPUT_SIZE, width * OUTPUT_SIZE, height * OUTPUT_SIZE);
      // Encode the small crop directly so completion does not depend on a canvas callback.
      const jpeg = canvas.toDataURL('image/jpeg', 0.9);
      const prefix = 'data:image/jpeg;base64,';
      if (!jpeg.startsWith(prefix) || jpeg.length === prefix.length) {
        throw new Error('사진을 저장할 수 없어요.');
      }
      const bytes = Uint8Array.from(atob(jpeg.slice(prefix.length)), (character) => character.charCodeAt(0));
      onApply(new File([bytes], 'profile.jpg', { type: 'image/jpeg' }));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '사진을 저장할 수 없어요.');
    }
  }

  return (
    <section ref={cropRef} tabIndex={-1} aria-label="사진 조정" className="team-photo-crop">
      <header className="grid grid-cols-3 items-center">
        <button type="button" className="justify-self-start" onClick={onCancel}>취소</button>
        <h1 className="text-center font-extrabold">사진 조절</h1>
        <button type="button" className="justify-self-end font-extrabold text-[#ff9a8f]" onClick={finish}
          disabled={!ratio}>완료</button>
      </header>
      <p className="my-4 text-center text-[13px] text-white/65">{label} · 사진을 끌어서 위치를 맞춰주세요.</p>
      <div className="relative mx-auto aspect-square w-[calc(100%-16px)] max-w-[342px] touch-none select-none overflow-hidden rounded-lg bg-[#24232a]"
        onPointerDown={(event) => {
          if (drag.current || !ratio) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          const previous = drag.current;
          if (!previous || previous.pointerId !== event.pointerId) return;
          const size = event.currentTarget.getBoundingClientRect().width;
          const x = offsetX + (event.clientX - previous.x) / size;
          const y = offsetY + (event.clientY - previous.y) / size;
          drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
          setPosition({ x, y });
        }}
        onPointerCancel={(event) => {
          if (drag.current?.pointerId === event.pointerId) drag.current = null;
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.pointerId === event.pointerId) drag.current = null;
        }}>
        <canvas ref={previewRef} role="img" aria-label="자를 사진"
          className="pointer-events-none absolute max-w-none"
          style={{ width: `${width * 100}%`, height: `${height * 100}%`, left: `${left * 100}%`, top: `${top * 100}%` }} />
        {shape === 'circle' && <div className="pointer-events-none absolute inset-0 rounded-full ring-[80px] ring-black/50" aria-hidden="true" />}
      </div>
      <div className="mx-auto mt-4 flex max-w-[342px] items-center gap-3">
        <button type="button" aria-label="축소" onClick={() => changeZoom(zoom - 0.25)} disabled={zoom <= 1}>−</button>
        <input type="range" className="min-w-0 flex-1 accent-[#e2564a]" min={1} max={3} step={0.01}
          aria-label="확대" value={zoom} onChange={(event) => changeZoom(Number(event.target.value))} />
        <button type="button" aria-label="확대" onClick={() => changeZoom(zoom + 0.25)} disabled={zoom >= 3}>+</button>
        <button type="button" className="text-xs text-white/70"
          onClick={() => { setZoom(1); setPosition({ x: 0, y: 0 }); }}>초기화</button>
      </div>
      {localError && <p role="alert" className="mt-4 text-center text-[13px] text-[#ff9a8f]">{localError}</p>}
    </section>
  );
}
