import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { Song } from '../api/concert';
import { getPerformanceSongs, getTeam, getTeamImageSrc, updateTeam, uploadTeamImage, type TeamEdit as TeamData } from '../api/management';
import FallbackImage from '../components/FallbackImage';
import { AdminIcon, AdminShell } from '../components/AdminShell';
import StoryThumbnail from '../components/StoryThumbnail';
import { albumImage } from '../lib/concert';
import TeamPhotoCrop from './TeamPhotoCrop';

type PhotoTarget = { kind: 'team' } | { kind: 'member'; memberId: number };

type PhotoSelection = {
  file: File;
  label: string;
  target: PhotoTarget;
};

export default function TeamEdit() {
  const { editToken = '' } = useParams();
  return <TeamEditor key={editToken} token={editToken} />;
}

function TeamEditor({ token }: { token: string }) {
  const debugPhotos = new URLSearchParams(window.location.search).get('photoDebug') === '1';
  const debugKey = 'team-photo-debug';
  const [photoLog, setPhotoLog] = useState<string[]>(() => {
    if (!debugPhotos) return [];
    try {
      return (sessionStorage.getItem(debugKey) ?? '').split('\n').filter(Boolean).slice(-8);
    } catch {
      return [];
    }
  });
  const photoLogRef = useRef(photoLog);
  const recordPhotoEvent = useCallback((event: string) => {
    if (!debugPhotos) return;
    const pageId = String(Math.trunc(performance.timeOrigin)).slice(-6);
    const entry = `${pageId} ${event}`;
    if (photoLogRef.current.at(-1) === entry) return;
    const log = [...photoLogRef.current.slice(-7), entry];
    photoLogRef.current = log;
    try {
      sessionStorage.setItem(debugKey, log.join('\n'));
    } catch {
      // Diagnostics should never interrupt editing.
    }
    setPhotoLog(log);
  }, [debugPhotos]);

  useEffect(() => {
    if (!debugPhotos) return;
    const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    recordPhotoEvent(`페이지 열림 (${navigation?.type ?? 'unknown'})`);
    if ('wasDiscarded' in document && document.wasDiscarded === true) recordPhotoEvent('이전 탭이 브라우저에서 정리됨');
    const recordReload = () => recordPhotoEvent('Vite 새로고침 요청');
    import.meta.hot?.on('vite:beforeFullReload', recordReload);
    return () => import.meta.hot?.off('vite:beforeFullReload', recordReload);
  }, [debugPhotos, recordPhotoEvent]);

  const [original, setOriginal] = useState<TeamData | null>(null);
  const [draft, setDraft] = useState<TeamData | null>(null);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [songs, setSongs] = useState<Song[]>([]);
  const [photo, setPhoto] = useState<PhotoSelection | null>(null);
  const backLocked = useRef(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const memberListRef = useRef<HTMLDivElement>(null);
  const photoReturn = useRef<{ input: HTMLInputElement; scrollTop: number } | null>(null);
  const draftPhotos = useRef(new Map<string, { file: File; uploadedUrl?: string }>());

  useLayoutEffect(() => {
    if (photo || !photoReturn.current) return;
    const { input, scrollTop } = photoReturn.current;
    photoReturn.current = null;
    if (!editing || !input.isConnected) return;
    input.focus({ preventScroll: true });
    if (memberListRef.current) memberListRef.current.scrollTop = scrollTop;
  }, [editing, photo]);

  useLayoutEffect(() => {
    if (editing) editorRef.current?.focus({ preventScroll: true });
  }, [editing]);

  useEffect(() => {
    const list = memberListRef.current;
    if (!editing || !list) return;
    let previousY = 0;

    function startScroll(event: TouchEvent) {
      previousY = event.touches[0]?.clientY ?? 0;
    }

    function keepScrollInside(event: TouchEvent) {
      if (!list || event.touches.length !== 1) return;
      const y = event.touches[0].clientY;
      const delta = y - previousY;
      previousY = y;
      const atTop = list.scrollTop <= 0;
      const atBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
      if (event.cancelable && ((delta > 0 && atTop) || (delta < 0 && atBottom))) {
        event.preventDefault();
      }
    }

    list.addEventListener('touchstart', startScroll, { passive: true });
    list.addEventListener('touchmove', keepScrollInside, { passive: false });
    return () => {
      list.removeEventListener('touchstart', startScroll);
      list.removeEventListener('touchmove', keepScrollInside);
    };
  }, [editing]);
  useEffect(() => {
    const photos = draftPhotos.current;
    return () => {
      for (const url of photos.keys()) URL.revokeObjectURL(url);
      photos.clear();
    };
  }, []);

  useEffect(() => {
    const currentUrls = new Set([draft?.profileImageUrl, ...(draft?.members.map((member) => member.profileImageUrl) ?? [])]);
    for (const url of draftPhotos.current.keys()) {
      if (currentUrls.has(url)) continue;
      URL.revokeObjectURL(url);
      draftPhotos.current.delete(url);
    }
  }, [draft]);

  useEffect(() => {
    function keepEditorOpen(event: PopStateEvent) {
      if (backLocked.current && !event.state?.teamEditOpen) {
        recordPhotoEvent('수정 중 뒤로가기 감지');
        window.history.forward();
      }
    }
    window.addEventListener('popstate', keepEditorOpen);
    return () => window.removeEventListener('popstate', keepEditorOpen);
  }, [recordPhotoEvent]);

  useEffect(() => {
    let active = true;
    getTeam(token)
      .then((team) => {
        if (!active) return;
        setOriginal(team);
        setDraft(team);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : '팀 정보를 불러오지 못했어요.');
      });
    return () => { active = false; };
  }, [token]);

  const songId = original?.songId;
  useEffect(() => {
    if (songId === undefined) return;
    const controller = new AbortController();
    getPerformanceSongs(controller.signal)
      .then((songs) => {
        if (!controller.signal.aborted) setSongs([...songs].sort((a, b) => a.sortOrder - b.sortOrder));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [songId]);

  function openEditor(button: HTMLButtonElement) {
    const history = window.history;
    if (!history.state?.teamEditOpen) {
      // Give Back a same-page entry so the popstate handler can keep the editor open.
      history.pushState({ ...history.state, teamEditOpen: true }, '');
    }
    backLocked.current = true;
    editButtonRef.current = button;
    recordPhotoEvent('수정창 열림');
    setEditing(true);
  }

  function hideEditor() {
    backLocked.current = false;
    setEditing(false);
    requestAnimationFrame(() => editButtonRef.current?.focus({ preventScroll: true }));
    if (window.history.state?.teamEditOpen) window.history.back();
  }

  function closeEditor() {
    recordPhotoEvent('수정 취소');
    setDraft(original);
    hideEditor();
    setPhoto(null);
    setError('');
  }

  function changeMember(memberId: number, changes: Partial<TeamData['members'][number]>) {
    setSaved(false);
    setDraft((team) => team && {
      ...team, members: team.members.map((member) => member.memberId === memberId ? { ...member, ...changes } : member),
    });
  }

  function changeTeamPhoto(profileImageUrl: string | null) {
    setSaved(false);
    setDraft((team) => team && { ...team, profileImageUrl });
  }

  function selectPhoto(file: File, input: HTMLInputElement, label: string, target: PhotoTarget) {
    if (pending || photo) return;
    setError('');
    if (debugPhotos) recordPhotoEvent(`파일 선택 · ${file.type || '형식 미표시'} · ${Math.ceil(file.size / 1024)} KiB`);
    if (file.size > 5 * 1024 * 1024) {
      recordPhotoEvent('사진 크기 제한 초과');
      setError('사진은 5MB 이하로 올려주세요.');
      return;
    }
    photoReturn.current = { input, scrollTop: memberListRef.current?.scrollTop ?? 0 };
    recordPhotoEvent('사진 파일 수신 · 조정 화면 열림');
    setPhoto({ file, label, target });
  }

  function closePhoto() {
    recordPhotoEvent('사진 조정 화면 닫힘');
    setPhoto(null);
  }

  function applyPhoto(file: File) {
    const input = photoReturn.current?.input;
    if (!photo || !input?.isConnected || pending) return;
    const { target } = photo;
    const url = URL.createObjectURL(file);
    draftPhotos.current.set(url, { file });
    if (target.kind === 'member') changeMember(target.memberId, { profileImageUrl: url });
    else changeTeamPhoto(url);
    closePhoto();
  }

  async function uploadDraftPhoto(url: string | null) {
    const photoDraft = url && draftPhotos.current.get(url);
    if (!photoDraft) return url;
    if (!photoDraft.uploadedUrl) {
      const { imageUrl } = await uploadTeamImage(token, photoDraft.file);
      photoDraft.uploadedUrl = imageUrl;
    }
    return photoDraft.uploadedUrl;
  }

  async function save() {
    if (!draft || !original || pending) return;
    const members = draft.members.flatMap((member, index) => {
      const before = original.members[index];
      const fields = {
        ...(member.profileImageUrl !== before.profileImageUrl && { profileImageUrl: member.profileImageUrl ?? null }),
        ...(member.instagramId !== before.instagramId && { instagramId: member.instagramId?.trim() || null }),
        ...(member.message !== before.message && { message: member.message?.trim() || null }),
      };
      return Object.keys(fields).length ? [{ memberId: member.memberId, ...fields }] : [];
    });
    const changes = {
      ...(draft.profileImageUrl !== original.profileImageUrl && { profileImageUrl: draft.profileImageUrl }),
      ...(members.length > 0 && { members }),
    };
    setError('');
    setSaved(false);
    if (!Object.keys(changes).length) {
      setError('변경된 내용이 없어요.');
      return;
    }
    setPending(true);
    try {
      if (changes.profileImageUrl !== undefined) {
        changes.profileImageUrl = await uploadDraftPhoto(changes.profileImageUrl);
      }
      for (const member of members) {
        if (member.profileImageUrl !== undefined) {
          member.profileImageUrl = await uploadDraftPhoto(member.profileImageUrl);
        }
      }
      const team = await updateTeam(token, changes);
      setOriginal(team);
      setDraft(team);
      setSaved(true);
      hideEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : '팀 정보를 저장하지 못했어요.');
    } finally {
      setPending(false);
    }
  }

  if (!original || !draft) {
    return <AdminShell dark><h1 className="text-xl font-black">팀 정보 수정</h1>
      {error ? <p role="alert" className="mt-3 text-[#ff9a8f]">{error}</p> : <p role="status" className="mt-3">팀 정보를 불러오는 중…</p>}
    </AdminShell>;
  }
  const inputClass = 'min-w-0 w-full rounded-[10px] border border-white/15 bg-[#1b1a21] px-2.5 py-2 text-[13px] placeholder:text-white/50';
  return (
    <>
      <div inert={editing}>
        <TeamPreview team={original} songs={songs} saved={saved} onEdit={openEditor} />
      </div>
      {debugPhotos && <pre className="pointer-events-none fixed inset-x-2 bottom-2 z-50 mx-auto max-w-[410px] whitespace-pre-wrap rounded bg-black/90 p-2 text-[11px] text-white">{photoLog.join('\n')}</pre>}
      {editing && (
        <>
          <div className="fixed inset-0 z-40 bg-[#100e15a0]" aria-hidden="true" />
          <div ref={editorRef} role="dialog" aria-modal="true" aria-labelledby="team-edit-title" tabIndex={-1}
            className="admin-dialog team-edit-sheet z-50 !bg-[#1b1a20] !px-0 !pt-3 !text-white outline-none"
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return;
              const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'))
                .filter((control) => !control.closest('[inert]'));
              const first = controls[0];
              const last = controls.at(-1);
              if (!first || !last) {
                event.preventDefault();
                return;
              }
              const active = document.activeElement;
              if (!controls.some((control) => control === active) || active === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus({ preventScroll: true });
              }
            }}>
          <div className="mx-auto mb-3 h-1 w-8 rounded bg-white/25" aria-hidden="true" />
          <div className="mx-5 mb-1 flex items-center justify-between gap-3">
            <h2 id="team-edit-title" className="text-xl font-black">팀 정보 수정</h2>
          </div>
          <p className="mx-5 mb-4 shrink-0 text-[13px] text-white/65">각자 자기 칸만 채우면 돼요.</p>
          <form inert={photo !== null} onSubmit={(event) => event.preventDefault()} className="flex min-h-0 flex-1 flex-col">
            <div ref={memberListRef} className="min-h-0 flex-1 overflow-y-auto overscroll-none px-5 pb-4">
              <fieldset disabled={pending} className="min-w-0 space-y-2.5">
                {draft.members.map((member) => (
                  <section key={member.memberId} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#24232a] p-3">
                    <PhotoPicker label={`${member.part} · ${member.name}`} url={member.profileImageUrl}
                      onSelect={(file, input) => selectPhoto(file, input, `${member.part} · ${member.name}`, { kind: 'member', memberId: member.memberId })} />
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-extrabold text-[#ff9a8f]">{member.part} · {member.name}</h3>
                      <input className={inputClass} aria-label={`${member.name} 인스타 아이디`} placeholder="@인스타 아이디" maxLength={30}
                        value={member.instagramId ?? ''} onChange={(event) => changeMember(member.memberId, { instagramId: event.target.value })} />
                      <input className={inputClass} aria-label={`${member.name} 한 줄 소개`} placeholder="하고 싶은 말" maxLength={500}
                        value={member.message ?? ''} onChange={(event) => changeMember(member.memberId, { message: event.target.value })} />
                      {member.profileImageUrl && <button type="button" className="text-xs text-white/60 underline"
                        onClick={() => changeMember(member.memberId, { profileImageUrl: null })}>사진 제거</button>}
                    </div>
                  </section>
                ))}
                <PhotoPicker label="스토리 사진 변경" story url={draft.profileImageUrl}
                  onSelect={(file, input) => selectPhoto(file, input, '스토리 사진', { kind: 'team' })} />
                {draft.profileImageUrl && <button type="button" className="text-xs text-white/60 underline" onClick={() => changeTeamPhoto(null)}>스토리 사진 제거</button>}
              </fieldset>
            </div>
            <fieldset disabled={pending} className="min-w-0 shrink-0 space-y-2.5 border-t border-white/10 px-5 pt-3">
              {error && <p role="alert" className="text-[13px] text-[#ff9a8f]">{error}</p>}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="rounded-xl bg-white/10 py-3 text-sm font-extrabold"
                  onClick={closeEditor}>취소</button>
                <button type="button" onClick={() => void save()}
                  className="rounded-xl bg-[#f2efe8] py-3 text-sm font-extrabold text-[#0b0a0e]">{pending ? '저장 중…' : '저장'}</button>
              </div>
            </fieldset>
          </form>
          {photo && (
            <TeamPhotoCrop file={photo.file} label={photo.label} shape={photo.target.kind === 'team' ? 'circle' : 'square'}
              onCancel={closePhoto} onApply={applyPhoto} onDiagnostic={debugPhotos ? recordPhotoEvent : undefined} />
          )}
          </div>
        </>
      )}
    </>
  );
}

function TeamPreview({ team, songs, saved, onEdit }: {
  team: TeamData;
  songs: Song[];
  saved: boolean;
  onEdit: (button: HTMLButtonElement) => void;
}) {
  const songIndex = songs.findIndex((song) => song.id === team.songId);
  const currentIndex = songs.findIndex((song) => song.isCurrent);
  const cover = albumImage(team);

  return (
    <main className="mx-auto min-h-dvh w-full max-w-[430px] bg-[#0b0a0e] pb-9 text-white">
      <header className="relative isolate overflow-hidden px-6 pb-7 pt-10">
        {cover && (
          <img src={cover} alt="" className="absolute -inset-5 -z-20 h-[calc(100%+40px)] w-[calc(100%+40px)] max-w-none object-cover blur-[22px] brightness-50" />
        )}
        <div className="absolute inset-0 -z-10 bg-linear-to-b from-[#0b0a0e]/10 to-[#0b0a0e]" />
        <div className="flex items-center gap-4">
          <FallbackImage src={cover} alt="앨범 커버" placeholder="앨범 커버"
            className="h-[92px] w-[92px] flex-none rounded-xl shadow-[0_10px_30px_rgba(0,0,0,.5)]" />
          <div className="min-w-0">
            {songIndex >= 0 && <p className="text-xs text-white/65">{String(songIndex + 1).padStart(2, '0')} / {songs.length}</p>}
            <h1 className="mb-1.5 mt-1 break-words text-[28px] font-black leading-[1.15]">{team.title}</h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm text-white/80">{team.artist}</span>
              {team.genre && <span className="rounded-full bg-white/12 px-2 py-1 text-[11px] font-bold leading-none">{team.genre}</span>}
            </div>
          </div>
        </div>
      </header>

      <div className="px-5">
        <div className="mb-5 flex items-center justify-between gap-3 rounded-[14px] border border-dashed border-[#e2564a]/45 bg-[#e2564a]/10 px-3.5 py-2">
          <p className="text-sm font-extrabold text-[#ff9a8f]">수정하는 곳</p>
          <button type="button" aria-haspopup="dialog" onClick={(event) => onEdit(event.currentTarget)}
            className="min-h-11 shrink-0 rounded-xl bg-[#a83931] px-4 text-sm font-extrabold">수정하기</button>
        </div>
        {saved && <p role="status" className="mb-4 text-[13px] text-[#9ee2ad]">팀 정보를 저장했어요.</p>}
        <section aria-labelledby="team-preview-story" className="mb-5">
          <h2 id="team-preview-story" className="mb-3 text-[15px] font-extrabold">스토리 사진</h2>
          <StoryThumbnail title={team.title} src={getTeamImageSrc(team.profileImageUrl)}
            active={songIndex < 0 || currentIndex < 0 || songIndex >= currentIndex} />
        </section>
        <section aria-labelledby="team-preview-members">
          <h2 id="team-preview-members" className="mb-3 text-[15px] font-extrabold">이 곡의 멤버</h2>
          {team.members.length > 0 ? (
            <ul className="grid grid-cols-2 gap-2.5">
              {team.members.map((member) => <TeamPreviewMember key={member.memberId} member={member} />)}
            </ul>
          ) : <p className="text-[13px] text-white/60">아직 등록된 멤버 정보가 없어요.</p>}
        </section>
      </div>
    </main>
  );
}

const PART_COLORS = [
  [/^보컬/, 'bg-[#e2564a]/20 text-[#ff9a8f]'],
  [/^기타/, 'bg-[#f2c14e]/18 text-[#f2c14e]'],
  [/^베이스/, 'bg-[#7aa6ff]/20 text-[#9dbcff]'],
  [/^드럼/, 'bg-[#6ed296]/18 text-[#7ed6a0]'],
  [/^(키보드|피아노|신디)/, 'bg-[#be96ff]/20 text-[#cdb0ff]'],
] as const;

function TeamPreviewMember({ member }: { member: TeamData['members'][number] }) {
  const { name, part, profileImageUrl, instagramId, message } = member;
  const instagram = instagramId?.replace(/^@/, '');
  const partColor = PART_COLORS.find(([match]) => match.test(part))?.[1] ?? 'bg-white/12 text-white/85';

  return (
    <li className="overflow-hidden rounded-[18px] border border-white/8 bg-[#16151b]">
      <FallbackImage src={getTeamImageSrc(profileImageUrl)} alt={`${name} 프로필 사진`} placeholder={`${name} 프로필 사진`}
        className="aspect-square w-full border-0 bg-[#24232a]" />
      <div className="space-y-1 px-3 pb-3 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${partColor}`}>{part}</span>
          <b className="min-w-0 break-words text-base font-extrabold leading-5">{name}</b>
        </div>
        {instagram && (
          <a href={`https://www.instagram.com/${encodeURIComponent(instagram)}/`} target="_blank" rel="noreferrer"
            className="block break-all text-[11.5px] text-white/70">@{instagram}</a>
        )}
        {message && <p className="break-words border-t border-white/8 pt-1.5 text-[12.5px] leading-relaxed text-white/88">“{message}”</p>}
      </div>
    </li>
  );
}

function PhotoPicker({ label, url, story = false, onSelect }: {
  label: string;
  url?: string | null;
  story?: boolean;
  onSelect: (file: File, input: HTMLInputElement) => void;
}) {
  return (
    <label className={`relative cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#ff9a8f] ${story ? 'flex items-center gap-3 rounded-[14px] bg-[#24232a] p-2.5' : 'aspect-square w-16 rounded-lg'}`}>
      <input type="file" className="sr-only" aria-label={story ? label : `${label} 사진 변경`} accept="image/jpeg,image/png,image/webp"
        onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          input.value = '';
          if (file) onSelect(file, input);
        }} />
      <div className={story ? 'rounded-full bg-linear-to-br from-[#f2b25a] via-[#e2564a] to-[#9c2f6b] p-0.5' : ''}>
        <FallbackImage src={getTeamImageSrc(url)} alt="" placeholder="+" className={`!text-[22px] ${story ? 'h-10 w-10 rounded-full bg-[#3a3941]' : 'aspect-square w-full rounded-lg'}`} />
      </div>
      {story ? <span><b className="block text-[13px]">{label}</b><span className="block text-[11px] text-white/65">홈 상단 팀 동그라미에 들어가요</span></span>
        : url && <span className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full bg-[#f2efe8] text-[#17161a]"><AdminIcon name="camera" size={14} /></span>}
    </label>
  );
}
