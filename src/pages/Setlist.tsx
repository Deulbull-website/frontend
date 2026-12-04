import { useEffect, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import Nav from '../components/Nav';
import FallbackImage from '../components/FallbackImage';
import { getSong, getSongs, type Song } from '../api/concert';
import { CONCERT, PLAYLIST_URL, albumImage, ddayLabel, useNow, youtubeVideoId } from '../lib/concert';

const POLL_MS = 5000; // 공연 중 곡 진행을 5초마다 다시 확인

// SETLIST 탭 — 공연 전(모든 곡 같은 밝기) / 공연 중(지난 곡은 흐리게, 현재 곡 강조) 타임테이블
export default function Setlist() {
  // 곡 목록은 서버(DB)에서 받아옴 (공연 중에는 5초마다 다시 확인)
  const [serverSongs, setServerSongs] = useState<Song[] | null>(null);
  const now = useNow();

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      getSongs()
        .then((list) => {
          if (cancelled) return;
          setServerSongs([...list].sort((a, b) => a.sortOrder - b.sortOrder));
        })
        .catch(() => {
          // 연결 실패 시 이전에 받은 값(또는 기본 목록)을 그대로 둠
        });
    };
    load();
    const timer = window.setInterval(load, POLL_MS);
    // 탭으로 다시 돌아오면 바로 최신 상태로 갱신
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const songs = serverSongs ?? [];
  const currentIdx = songs.findIndex((s) => s.isCurrent);
  const current = currentIdx >= 0 ? songs[currentIdx] : null;
  const total = songs.length;

  return (
    <div className="relative mx-auto min-h-screen w-full max-w-[430px] bg-[#0b0a0e] pb-[130px] text-white">
      <Nav />

      <div className="flex items-start justify-between px-5 pb-2.5 pt-5">
        <div>
          <h1 className="m-0 text-xl font-black">Setlist</h1>
          <span className="text-xs text-white/64">
            {current
              ? `총 ${total}곡 · ${currentIdx + 1} / ${total} 진행 중`
              : `총 ${total}곡 · ${CONCERT.showStartLabel} 시작`}
          </span>
        </div>
        <a
          href={PLAYLIST_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-[24px] items-center gap-[3px] rounded-[12px] bg-[#f2efe8] px-[7px] text-[12px] font-medium leading-none tracking-[-0.06em] text-[#0b0a0e]"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 4v16l14-8Z" fill="currentColor" />
          </svg>
          전체 재생
        </a>
      </div>

      {serverSongs === null && <p className="px-5 pt-10 text-center text-sm text-white/64">불러오는 중…</p>}
      {serverSongs !== null && songs.length === 0 && (
        <p className="px-5 pt-10 text-center text-sm text-white/64">셋리스트는 아직 준비 중이에요.</p>
      )}
      <div className="flex flex-col px-3">
        {songs.map((song, idx) => (
          <SongRow key={song.id} song={song} index={idx} state={current ? (idx < currentIdx ? 'past' : idx === currentIdx ? 'live' : 'next') : 'next'} />
        ))}
      </div>

      {/* 하단 고정 바 */}
      {(
        <div className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[430px] animate-[bar-up_0.6s_cubic-bezier(0.22,1,0.36,1)_both] px-3.5 pb-7">
          {current ? (
            <div className="grid grid-cols-[62px_minmax(0,1fr)_34px] items-center gap-3.5 rounded-[20px] border border-[#e2564a]/45 bg-[#1d1c23] px-4 py-4 shadow-[0_14px_40px_rgba(0,0,0,.6)]">
              <Cover song={current} size={62} radius="rounded-[10px]" />
              <Link to={`/setlist/${current.id}`} className="min-w-0 -translate-y-[6px]">
                <span className="text-[10.5px] font-extrabold tracking-[0.12em] text-[#ff9a8f]">● NOW ON STAGE</span>
                <b className="block truncate text-[15px]">{current.title}</b>
                <span className="block truncate text-xs text-white/64">{current.artist}</span>
              </Link>
              <PlayLink song={current} variant="ember" size={30} className="-translate-y-[3px]" />
            </div>
          ) : (
            <div className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 rounded-[18px] border border-white/12 bg-[#1d1c23] py-2.5 pl-3 pr-3.5 shadow-[0_14px_40px_rgba(0,0,0,.6)]">
              <img src="/images/logo.png" alt="" className="h-12 w-12 rounded-[10px] bg-black object-cover" />
              <span className="min-w-0">
                <span className="text-[10.5px] font-extrabold tracking-[0.12em] text-white/62">{CONCERT.title}</span>
                <b className="block text-[15px]">공연 시작 전입니다</b>
                <span className="text-xs text-white/64">
                  {CONCERT.doorLabel} 입장 · 17:00 시작
                </span>
              </span>
              <span className="font-['Bebas_Neue',_Impact,_sans-serif] text-2xl tracking-[0.04em] text-[#ff9a8f]">
                {ddayLabel(CONCERT.showStartAt, now)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SongRow({ song, index, state }: { song: Song; index: number; state: 'past' | 'live' | 'next' }) {
  const num = String(index + 1).padStart(2, '0');
  const live = state === 'live';
  return (
    <div
      className={`relative grid grid-cols-[28px_64px_minmax(0,1fr)_40px] items-center gap-4 px-2.5 py-4 ${
        live ? 'rounded-[14px] border border-[#e2564a]/40 bg-[#e2564a]/12' : ''
      } ${state === 'past' ? 'opacity-[0.62]' : ''}`}
    >
      {/* 행 전체를 누르면 곡 상세(팀 정보)로 이동 — 재생 버튼은 위에 따로 둬서 겹치지 않게 함 */}
      <Link to={`/setlist/${song.id}`} aria-label={`${song.title} 팀 정보 보기`} className="absolute inset-0 rounded-[14px]" />
      {live ? (
        <span className="flex h-[18px] items-end justify-center gap-[3px]" aria-hidden="true">
          {[0, 0.2, 0.4].map((d) => (
            <i key={d} className="w-[4px] bg-[#e2564a]" style={{ animation: `eq .9s ease-in-out ${d}s infinite` }} />
          ))}
        </span>
      ) : (
        <span className={`text-center text-base ${state === 'past' ? '' : 'text-white/64'}`}>{num}</span>
      )}
      <Cover song={song} size={64} />
      <span className="pointer-events-none min-w-0">
        <span className="flex min-h-[24px] min-w-0 items-center gap-2">
          {live && (
            <span className="inline-flex h-[15px] flex-none translate-y-[1.5px] items-center gap-[2px] rounded-[8px] bg-[#e2564a] px-[6.5px] pb-px text-[10.5px] font-bold leading-none text-white">
              <i className="block h-[4px] w-[4px] translate-y-[0.5px] rounded-full bg-white" />
              LIVE
            </span>
          )}
          <b className={`block min-w-0 truncate text-[19px] leading-[24px] ${live ? 'text-[#ff9a8f]' : ''}`}>{song.title}</b>
        </span>
        <span className={`mt-0.5 block truncate text-[15.5px] ${state === 'past' ? '' : 'text-white/64'}`}>{song.artist}</span>
      </span>
      <PlayLink song={song} variant={live ? 'solid' : 'ghost'} size={live ? 27 : 32} />
    </div>
  );
}

function Cover({ song, size, radius = 'rounded-lg' }: { song: Song; size: number; radius?: string }) {
  return (
    <span className={`pointer-events-none block overflow-hidden bg-[#24232a] ${radius}`} style={{ width: size, height: size }}>
      <FallbackImage
        src={albumImage(song)}
        alt=""
        placeholder="♪"
        className="h-full w-full border-0 bg-transparent text-lg text-white/40"
      />
    </span>
  );
}

function PlayLink({
  song,
  variant,
  size,
  className = '',
}: {
  song: Song;
  variant: 'ghost' | 'solid' | 'ember';
  size: number;
  className?: string;
}) {
  const circle = variant === 'ember' ? '#e2564a' : variant === 'solid' ? '#fff' : 'rgba(255,255,255,.14)';
  const arrow = variant === 'solid' ? '#0b0a0e' : '#fff';
  const detailUrl = `/setlist/${song.id}#original-song`;

  async function openVideo(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();

    // 브라우저가 팝업을 막지 않도록 클릭 이벤트 안에서 먼저 탭을 연다.
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;

    let destination = detailUrl;
    try {
      const detail = await getSong(song.id);
      const id = youtubeVideoId(detail.youtubeUrl);
      if (id) destination = `https://www.youtube.com/watch?v=${id}`;
    } catch {
      // 영상 주소를 읽지 못하면 해당 곡의 원곡 듣기 구역으로 이동한다.
    }

    if (tab && !tab.closed) tab.location.replace(destination);
    else if (!tab) window.location.assign(destination);
  }

  return (
    <Link
      to={detailUrl}
      onClick={openVideo}
      aria-label={`${song.title} 원곡 듣기`}
      className={`relative z-10 grid place-items-center rounded-full transition-transform hover:scale-110 active:scale-90 ${className}`}
    >
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill={circle} />
        <path d="M10 8v8l6-4Z" fill={arrow} />
      </svg>
    </Link>
  );
}
