import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSongs, resolveTeamImageUrl, type Song } from '../api/concert';
import { useEdgeBounce } from '../hooks/useEdgeBounce';
import StoryThumbnail from './StoryThumbnail';

// 메뉴 아래에 가로로 나열되는 "팀 스토리" 원형 썸네일 — 곡(팀) 하나당 원 하나.
// 서버(/api/songs)에서 곡 목록을 받아 옆으로 스크롤하며 볼 수 있고,
// 원을 누르면 그 팀의 상세 페이지(/setlist/:songId)로 이동함.
// 스토리에 등록한 팀 사진이 없으면 기본 프로필 이미지를 보여줌.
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
        // 서버에 연결이 안 되면 원을 보여주지 않음
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onScroll = useEdgeBounce();
  const songs = serverSongs ?? [];

  // 이미 공연한 팀(현재 곡보다 앞 순서)은 회색 링, 나머지는 주황 링. 공연 전에는 전부 주황 링
  const currentIdx = songs.findIndex((s) => s.isCurrent);

  return (
    <div onScroll={onScroll} className="flex gap-3.5 overflow-x-auto px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {songs.map((song, i) => (
        <StoryItem
          key={`${song.id}:${song.teamProfileImageUrl ?? ''}`}
          song={song}
          active={currentIdx < 0 || i >= currentIdx}
        />
      ))}
    </div>
  );
}

function StoryItem({ song, active }: { song: Song; active: boolean }) {
  return (
    <Link
      to={`/setlist/${song.id}`}
      // 홈에서 들어왔다는 표시 — 팀 상세의 뒤로가기가 SETLIST가 아니라 홈으로 돌아가게 함
      state={{ from: 'home' }}
      className="flex w-[66px] flex-none flex-col items-center gap-2 text-xs text-white/86"
    >
      <StoryThumbnail title={song.title} src={resolveTeamImageUrl(song.teamProfileImageUrl)} active={active} />
      <span className="w-full truncate text-center">{song.title}</span>
    </Link>
  );
}
