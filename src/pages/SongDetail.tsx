import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import FallbackImage from '../components/FallbackImage';
import { getSong, getSongs, resolveTeamImageUrl, type Song, type SongDetail as SongDetailData } from '../api/concert';
import { albumImage, youtubeVideoId } from '../lib/concert';

// 파트별 색 칩: 보컬 주황 · 기타 노랑 · 베이스 파랑 · 드럼 초록 · 키보드 보라 (그 외는 회색)
function partChipClass(part: string) {
  if (part.startsWith('보컬')) return 'bg-[#e2564a]/20 text-[#ff9a8f]';
  if (part.startsWith('기타')) return 'bg-[#f2c14e]/18 text-[#f2c14e]';
  if (part.startsWith('베이스')) return 'bg-[#7aa6ff]/20 text-[#9dbcff]';
  if (part.startsWith('드럼')) return 'bg-[#6ed296]/18 text-[#7ed6a0]';
  if (part.startsWith('키보드') || part.startsWith('피아노') || part.startsWith('신디'))
    return 'bg-[#be96ff]/20 text-[#cdb0ff]';
  return 'bg-white/12 text-white/85';
}

// 곡 상세 — 곡 정보 + 이 곡의 멤버 카드(2열) + 원곡 듣기
export default function SongDetail() {
  const { songId = '' } = useParams();
  const navigate = useNavigate();
  // 홈의 스토리 원에서 들어왔으면(state.from === 'home') 뒤로가기도 홈으로, 아니면 SETLIST로
  const { state, hash } = useLocation();
  const from = (state as { from?: string } | null)?.from; // 어디서 들어왔는지: 홈 스토리 원('home') · 챗봇('chatbot')
  const fromHome = from === 'home';
  const listenSection = useRef<HTMLElement>(null);
  const [serverSong, setServerSong] = useState<SongDetailData | null>(null);
  const [failed, setFailed] = useState(false);
  const [serverList, setServerList] = useState<Song[]>([]);
  // 곡을 바꾸면(주소 변경) 재생 상태가 초기화되도록 곡 번호를 같이 기억
  const [playingFor, setPlayingFor] = useState<string | null>(null);
  const playing = playingFor === songId;
  const setPlaying = (v: boolean) => setPlayingFor(v ? songId : null);

  useEffect(() => {
    window.scrollTo(0, 0);
    let cancelled = false;
    getSong(songId)
      .then((s) => {
        if (!cancelled) setServerSong(s);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    // "03 / 20" 표시용 전체 곡 목록 (실패해도 상세는 그대로 보여줌)
    getSongs()
      .then((l) => {
        if (!cancelled) setServerList([...l].sort((a, b) => a.sortOrder - b.sortOrder));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [songId]);

  const list = serverList;
  const song: SongDetailData | null =
    serverSong && String(serverSong.id) === songId ? serverSong : null;
  const videoId = youtubeVideoId(song?.youtubeUrl);
  const cover = song ? albumImage(song) : null;
  const error = song ? null : failed ? 'notfound' : 'loading';
  const idx = song ? list.findIndex((s) => s.id === song.id) : -1;

  useEffect(() => {
    if (hash === '#original-song' && song) listenSection.current?.scrollIntoView();
  }, [hash, song]);

  return (
    <div className="mx-auto min-h-screen w-full max-w-[430px] bg-[#0b0a0e] pb-9 text-white">
      {/* 상단: 앨범 커버를 배경으로 사용하는 헤더 */}
      <div className="relative h-[186px] overflow-hidden">
        {cover && (
          <img
            src={cover}
            alt=""
            className="absolute -inset-[30px] h-[calc(100%+60px)] w-[calc(100%+60px)] max-w-none object-cover blur-[22px] brightness-50"
          />
        )}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,10,14,.1),#0b0a0e)]" />
        <button
          type="button"
          aria-label="뒤로"
          onClick={() =>
            fromHome ? navigate('/', { state: { toAbout: true } }) : from === 'chatbot' ? navigate('/chatbot') : navigate('/setlist')
          }
          className="relative ml-4 mt-4 inline-block"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </button>
        {song && (
          <div className="relative flex items-center gap-4 px-6 pt-4">
            <FallbackImage
              src={cover}
              alt="앨범 커버"
              placeholder="앨범 커버"
              className="h-[92px] w-[92px] flex-none rounded-xl shadow-[0_10px_30px_rgba(0,0,0,.5)]"
            />
            <div className="min-w-0">
              <span className="text-xs text-white/64">{idx >= 0 ? `${String(idx + 1).padStart(2, '0')} / ${list.length}` : '곡 정보'}</span>
              <h1 className="mb-1.5 mt-1 break-words text-[28px] font-black leading-[1.15]">{song.title}</h1>
              {/* 좁은 화면(아이폰 등)에서 장르 칩이 아티스트 옆에 안 들어가면 자연스럽게 아래 줄로 내려가도록 flex-wrap.
                  내려가도 왼쪽 선이 아티스트 이름과 맞음 (예전엔 칩에 왼쪽 여백이 있어서 삐뚤어졌음) */}
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
                <span className="text-sm text-white/82">{song.artist}</span>
                {song.genre && (
                  <span className="inline-flex h-[22px] items-center rounded-[11px] bg-white/12 px-2 text-[11px] font-bold leading-none">
                    {song.genre}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {error || !song ? (
        <p className="px-6 pt-10 text-center text-sm text-white/64">
          {error === 'loading' ? '불러오는 중…' : '존재하지 않는 곡이에요.'}
        </p>
      ) : (
        <div className="px-5 pt-2.5">
          <p className="mb-3 text-[15px] font-extrabold">이 곡의 멤버</p>
          {song.members.length === 0 ? (
            <p className="text-[13px] text-white/58">아직 등록된 멤버 정보가 없어요.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {song.members.map((m) => (
                <div
                  key={`${m.name}-${m.part}`}
                  className="flex flex-col overflow-hidden rounded-[18px] border border-white/8 bg-[#16151b]"
                >
                  <FallbackImage
                    src={resolveTeamImageUrl(m.profileImageUrl)}
                    alt={`${m.name} 프로필 사진`}
                    placeholder=""
                    className="aspect-square w-full border-0 bg-[#24232a]"
                  />
                  <div className="flex flex-col gap-[3px] px-3 pb-3 pt-2.5">
                    <span className="flex items-center gap-1.5">
                      {/* 파트(칩)가 왼쪽, 이름이 오른쪽 — 칩 높이(20px)와 이름 줄 높이를 같게 해서 위아래 가운데를 맞춤 */}
                      <span className={`inline-flex h-5 flex-none items-center justify-center rounded-[10px] px-2 text-center text-[10.5px] font-bold leading-none ${partChipClass(m.part)}`}>
                        {m.part}
                      </span>
                      <b className="text-base font-extrabold leading-5">{m.name}</b>
                    </span>
                    {m.instagramId && (
                      <a
                        href={`https://www.instagram.com/${m.instagramId.replace(/^@/, '')}/`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-4 items-center gap-1 text-[11.5px] leading-none text-white/70"
                      >
                        <svg className="flex-none translate-y-[1px]" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <rect x="3" y="3" width="18" height="18" rx="5" />
                          <circle cx="12" cy="12" r="4.2" />
                        </svg>
                        {m.instagramId.startsWith('@') ? m.instagramId : `@${m.instagramId}`}
                      </a>
                    )}
                    {m.message && (
                      <p className="mt-[3px] border-t border-white/8 pt-1.5 text-[12.5px] leading-[1.6] text-white/88">
                        “{m.message}”
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <section ref={listenSection} id="original-song" className="mt-12">
            <p className="mb-3 text-[15px] font-extrabold">원곡 듣기</p>
            {videoId ? (

              <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#2a1a14,#16151b)]">
                {playing ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
                    title={`${song.artist} - ${song.title}`}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="absolute inset-0 h-full w-full border-0"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlaying(true)}
                    aria-label={`${song.title} 원곡 재생`}
                    className="absolute inset-0 block h-full w-full"
                  >
                    <img
                      src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                      alt=""
                      className="h-full w-full object-cover opacity-80"
                    />
                    <span className="absolute left-1/2 top-1/2 grid h-11 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-xl bg-[#ff0033]">
                      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M7 4v16l13-8Z" fill="#fff" />
                      </svg>
                    </span>
                    <span className="absolute bottom-2.5 left-3 right-3 truncate text-left text-xs font-bold">
                      {song.artist} - {song.title}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-white/58">등록된 원곡 영상이 없어요.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
