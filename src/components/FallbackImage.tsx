import { useState } from 'react';

// 사진 파일이 없거나 불러오기에 실패하면 점선 박스 + 안내 문구를 대신 보여주는 이미지
export default function FallbackImage({
  src,
  alt,
  placeholder,
  className = '',
}: {
  src?: string | null;
  alt: string;
  placeholder: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;

  if (failed) {
    return (
      <div
        className={`grid place-items-center border border-dashed border-white/25 bg-white/[0.03] px-2 text-center text-xs text-white/50 ${className}`}
      >
        {placeholder}
      </div>
    );
  }
  return <img src={src} alt={alt} onError={() => setFailedSrc(src)} className={`object-cover ${className}`} />;
}
