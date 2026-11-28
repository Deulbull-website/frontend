import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSongs, type Song } from '../api/concert';
import { FALLBACK_SONGS } from '../lib/concert';
import { useEdgeBounce } from '../hooks/useEdgeBounce';

// 메뉴 아래에 가로로 나열되는 "팀 스토리" 원형 썸네일 — 곡(팀) 하나당 원 하나.
// 서버(/api/songs)에서 곡 목록을 받아 옆으로 스크롤하며 볼 수 있고,
// 원을 누르면 그 팀의 상세 페이지(/setlist/:songId)로 이동함.
// 팀 대표 사진이 없으면 아래 두 장을 번갈아 대신 보여줌.
const FALLBACK_IMAGES = ['/images/story/story-1.jpg', '/images/story/story-2.jpg'];

/* [기존 — 고정 6개 원] 팀 데이터 연동으로 주석 처리
const STORIES = [
  { label: '불시', src: '/images/story/story-1.jpg', active: true },
  { label: '소나기', src: '/images/story/story-2.jpg', active: true },
  { label: '새벽세시', src: '/images/story/story-3.jpg', active: true },
  { label: '모닥불', src: '/images/story/story-4.jpg', active: true },
  { label: '노을', src: '/images/story/story-5.jpg', active: false },
  { label: '들꽃', src: '/images/story/story-6.jpg', active: false },
];
*/

export default function StoryCircles() {
  const [serverSongs, setServerSongs] = useState<Song[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSongs()
      .then((list) => {
        if (!cancelled) setServerSongs([...list].sort((a, b) => a.sortOrder - b.sortOrder));
      })
      .catch(() => {
        // 서버에 연결이 안 되면 기본 곡 목록으로 원을 그대로 보여줌
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onScroll = useEdgeBounce();
  const songs = serverSongs && serverSongs.length > 0 ? serverSongs : FALLBACK_SONGS;

  // 이미 공연한 팀(현재 곡보다 앞 순서)은 회색 링, 나머지는 주황 링. 공연 전에는 전부 주황 링
  const currentIdx = songs.findIndex((s) => s.isCurrent);

  return (
    <div onScroll={onScroll} className="flex gap-3.5 overflow-x-auto px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {songs.map((song, i) => (
        <StoryItem
          key={song.id}
          song={song}
          fallback={FALLBACK_IMAGES[i % FALLBACK_IMAGES.length]}
          active={currentIdx < 0 || i >= currentIdx}
        />
      ))}
    </div>
  );
}

function StoryItem({ song, fallback, active }: { song: Song; fallback: string; active: boolean }) {
  const [src, setSrc] = useState(song.teamProfileImageUrl || fallback);
  const [failed, setFailed] = useState(false);

  return (
    <Link
      to={`/setlist/${song.id}`}
      // 홈에서 들어왔다는 표시 — 팀 상세의 뒤로가기가 SETLIST가 아니라 홈으로 돌아가게 함
      state={{ from: 'home' }}
      className="flex w-[66px] flex-none flex-col items-center gap-2 text-xs text-white/86"
    >
      {/* 바깥 링(2px) → 안쪽 어두운 테두리(2.5px) → 사진 */}
      <span
        className="block h-[66px] w-[66px] rounded-full p-0.5"
        style={{
          background: active
            ? 'linear-gradient(135deg, #ffb35c, #ff6a1f 50%, #c4460f)'
            : 'rgba(255,255,255,.28)',
        }}
      >
        <span className="grid h-full w-full place-items-center overflow-hidden rounded-full border-[2.5px] border-[#0a0a0c] bg-[#1b1b1f]">
          {failed ? (
            <span className="px-1 text-center text-[10px] leading-tight text-white/45">{song.title}</span>
          ) : (
            <img
              src={src}
              alt={song.title}
              onError={() => {
                // 팀 사진을 못 불러오면 기본 이미지로, 그것도 안 되면 곡 제목 글자로
                if (src !== fallback) setSrc(fallback);
                else setFailed(true);
              }}
              className="h-full w-full object-cover"
            />
          )}
        </span>
      </span>
      <span className="w-full truncate text-center">{song.title}</span>
    </Link>
  );
}
