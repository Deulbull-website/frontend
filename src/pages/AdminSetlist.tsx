import { useEffect, useRef, useState } from 'react';
import { ApiError, type Song } from '../api/concert';
import { clearCurrentSong, getPerformanceSongs, moveCurrentSong, type SongDirection } from '../api/management';
import { AdminHeader, AdminIcon, AdminShell } from '../components/AdminShell';

export default function AdminSetlist({ onBack, onSessionExpired }: {
  onBack: () => void;
  onSessionExpired: () => void;
}) {
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const moving = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    getPerformanceSongs(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setSongs([...result].sort((a, b) => a.sortOrder - b.sortOrder));
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : '셋리스트를 불러오지 못했어요.');
        }
      });
    return () => controller.abort();
  }, [revision]);

  async function move(direction: SongDirection) {
    if (moving.current) return;
    moving.current = true;
    setPending(true);
    setError('');
    try {
      const current = await moveCurrentSong(direction);
      setSongs((list) => list?.map((song) => song.id === current.id ? current : { ...song, isCurrent: false }) ?? null);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onSessionExpired();
      } else {
        setError(err instanceof Error ? err.message : '곡을 변경하지 못했어요.');
      }
    } finally {
      moving.current = false;
      setPending(false);
    }
  }

  async function reset() {
    if (moving.current || !window.confirm('공연 시작 전 상태로 되돌릴까요? 관객 SETLIST의 현재 곡 표시가 사라져요.')) return;
    moving.current = true;
    setPending(true);
    setError('');
    try {
      const result = await clearCurrentSong();
      setSongs([...result].sort((a, b) => a.sortOrder - b.sortOrder));
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onSessionExpired();
      } else {
        setError(err instanceof Error ? err.message : '초기화하지 못했어요.');
      }
    } finally {
      moving.current = false;
      setPending(false);
    }
  }

  const ordered = songs ?? [];
  const index = ordered.findIndex((song) => song.isCurrent);
  const current = ordered[index];
  const previous = ordered[index - 1];
  const next = ordered[index + 1];
  const upcoming = ordered.slice(index + 1, index + 4);

  return (
    <AdminShell dark>
      <div className="[&_.admin-muted]:!text-white/65">
        <AdminHeader title="곡 넘기기" detail="변경한 곡이 관객 SETLIST에 반영돼요" onBack={onBack} />
      </div>
      {error && (
        <div role="alert" className="mb-3 text-[13px] text-[#ff9a8f]">
          <p>{error}</p>
          <button type="button" className="mt-2 underline" onClick={() => {
            setError('');
            setSongs(null);
            setRevision((value) => value + 1);
          }}>셋리스트 다시 불러오기</button>
        </div>
      )}
      {!songs && !error && <p role="status" className="text-sm text-white/65">셋리스트를 불러오는 중…</p>}
      {songs?.length === 0 && <p className="text-sm text-white/65">등록된 곡이 없어요.</p>}
      {ordered.length > 0 && (
        <>
          <section className="rounded-[22px] border border-[#79362f] bg-linear-to-br from-[#271815] to-[#16151a] p-[22px]" aria-live="polite">
            <span className="inline-flex rounded-full bg-[#ce4b3d] px-2.5 py-1 text-xs font-black">
              {current ? `● NOW · ${index + 1} / ${ordered.length}` : `공연 전 · ${ordered.length}곡`}
            </span>
            <h2 className="mt-4 text-3xl leading-tight font-black">{current?.title ?? '공연 시작 전'}</h2>
            {current && <p className="mt-1 text-sm text-white/70">{current.artist}</p>}
            <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
              <div className="h-full rounded-full bg-[#e2564a]" style={{ width: `${(index + 1) / ordered.length * 100}%` }} />
            </div>
          </section>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <SongButton direction="prev" title="이전 곡" song={previous} disabled={pending || Boolean(error)} onClick={move} />
            <SongButton direction="next" title={current ? '다음 곡' : '첫 곡 시작'} song={next} disabled={pending || Boolean(error)} onClick={move} />
          </div>
          {pending && <p role="status" className="mt-3 text-sm text-white/70">현재 곡을 변경하는 중…</p>}
          {current && (
            <button
              type="button"
              onClick={() => void reset()}
              disabled={pending}
              className="mt-3 w-full rounded-[14px] border border-white/15 py-2.5 text-[13px] font-bold text-white/70 disabled:opacity-40"
            >
              공연 시작 전으로 초기화
            </button>
          )}
          <h2 className="mb-2 mt-6 px-1 text-[13px] font-extrabold text-white/75">다음 순서</h2>
          {upcoming.length ? (
            <ol className="divide-y divide-white/10">
              {upcoming.map((song) => (
                <li key={song.id} className="flex items-start gap-2 px-1 py-3 text-[13px]">
                  <span className="text-white/60">{String(song.sortOrder).padStart(2, '0')}</span>
                  <b className="min-w-0 flex-1 break-words">{song.title}</b>
                  <span className="max-w-[35%] text-right text-white/60">{song.artist}</span>
                </li>
              ))}
            </ol>
          ) : <p className="px-1 text-sm text-white/65">마지막 곡이에요.</p>}
        </>
      )}
    </AdminShell>
  );
}

function SongButton({ direction, title, song, disabled, onClick }: {
  direction: SongDirection;
  title: string;
  song?: Song;
  disabled: boolean;
  onClick: (direction: SongDirection) => void;
}) {
  const next = direction === 'next';
  return (
    <button type="button" disabled={!song || disabled}
      onClick={() => onClick(direction)}
      className={`flex min-h-36 flex-col items-center justify-center gap-2 rounded-[22px] px-3 py-4 text-center enabled:cursor-pointer disabled:opacity-45 ${next ? 'bg-[#f2efe8] text-[#17161a]' : 'bg-[#1d1c23] text-white'}`}>
      <AdminIcon name={next ? 'right' : 'back'} size={36} />
      <b className="min-w-0 break-words text-[14px]">{title}</b>
      {song && <span className="min-w-0 break-words text-[12px] opacity-70">{song.title}</span>}
    </button>
  );
}
