import { useState } from 'react';

const DEFAULT_PROFILE = '/images/story/default-profile.svg';

export default function StoryThumbnail({ title, src, active }: { title: string; src?: string; active: boolean }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const imageSrc = src && src !== failedSrc ? src : DEFAULT_PROFILE;

  return (
    <span
      className="block h-[66px] w-[66px] rounded-full p-0.5"
      style={{
        background: active
          ? 'linear-gradient(135deg, #ffb35c, #ff6a1f 50%, #c4460f)'
          : 'rgba(255,255,255,.28)',
      }}
    >
      <span className="grid h-full w-full place-items-center overflow-hidden rounded-full border-[2.5px] border-[#0a0a0c] bg-[#1b1b1f]">
        {imageSrc === DEFAULT_PROFILE && fallbackFailed ? (
          <span className="px-1 text-center text-[10px] leading-tight text-white/45">{title}</span>
        ) : (
          <img
            key={imageSrc}
            src={imageSrc}
            alt={title}
            onError={() => {
              if (imageSrc === DEFAULT_PROFILE) setFallbackFailed(true);
              else setFailedSrc(imageSrc);
            }}
            className="h-full w-full object-cover"
          />
        )}
      </span>
    </span>
  );
}
