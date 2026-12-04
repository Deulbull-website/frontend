import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError, type PayMethod } from '../api/concert';
import {
  cancelReservation, getReservations, getSession, getTeamLinks, getTicketMessageLogs, login, setEnteredCount, setPaymentStatus, updateReservation,
  type AdminReservation, type ReservationEdit, type TeamLink,
} from '../api/management';
import { AdminHeader, AdminIcon, AdminLogin, AdminSheet, AdminShell } from '../components/AdminShell';
import { CONCERT, formatPhone, won } from '../lib/concert';
import AdminSetlist from './AdminSetlist';
import AdminSms from './AdminSms';

type AdminSection = 'reservations' | 'sms' | 'teams' | 'setlist';

export default function AdminConcert() {
  const [access, setAccess] = useState<'loading' | 'signed-out' | 'signed-in'>('loading');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const expireSession = useCallback(() => {
    setError('관리자 비밀번호로 다시 로그인해 주세요.');
    setAccess('signed-out');
  }, []);

  useEffect(() => {
    let active = true;
    getSession()
      .then(({ role }) => {
        if (active) setAccess(role === '관리자' ? 'signed-in' : 'signed-out');
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status !== 401) setError(err.message);
        setAccess('signed-out');
      });
    return () => { active = false; };
  }, []);

  async function submit(password: string) {
    if (pending) return false;
    setError('');
    setPending(true);
    try {
      await login('관리자', password);
      const session = await getSession();
      if (session.role !== '관리자') throw new Error('관리자 비밀번호를 확인해 주세요.');
      setAccess('signed-in');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인에 실패했어요.');
      return false;
    } finally {
      setPending(false);
    }
  }

  if (access === 'loading') {
    return <AdminShell dark><p role="status" className="pt-12 text-center">로그인 상태 확인 중…</p></AdminShell>;
  }
  if (access === 'signed-out') return <AdminLogin error={error} pending={pending} onLogin={submit} />;
  return <AdminDashboard onSessionExpired={expireSession} />;
}

function AdminDashboard({ onSessionExpired }: { onSessionExpired: () => void }) {
  const { section } = useParams();
  const navigate = useNavigate();
  const { key: locationKey, state } = useLocation();
  // The dashboard stays mounted when browser Back unmounts the reservation editor.
  const [pendingWrites, setPendingWrites] = useState(0);
  const [homeReservations, setHomeReservations] = useState<AdminReservation[] | null>(null);
  const applyPayment = useCallback((updated: AdminReservation) => {
    setHomeReservations((items) => items?.map((item) => item.id === updated.id ? updated : item) ?? null);
  }, []);
  const invalidateHome = useCallback(() => setHomeReservations(null), []);
  const trackWrite = useCallback(async <T,>(write: () => Promise<T>) => {
    setPendingWrites((count) => count + 1);
    try {
      return await write();
    } finally {
      setPendingWrites((count) => count - 1);
    }
  }, []);

  function openSection(section: AdminSection) {
    void navigate(`/admin/${section}`, { state: { fromAdminHome: true } });
  }

  function goHome() {
    if (state?.fromAdminHome === true) void navigate(-1);
    else void navigate('/admin', { replace: true });
  }

  if (!section) return <AdminHome key={locationKey} onOpen={openSection} onSessionExpired={onSessionExpired}
    waitingForSave={pendingWrites > 0} items={homeReservations} onLoad={setHomeReservations} />;
  if (section === 'sms') return <AdminSms onBack={goHome} onSessionExpired={onSessionExpired}
    waitingForSave={pendingWrites > 0} trackWrite={trackWrite} onSmsProcessed={invalidateHome} />;
  if (section === 'setlist') return <AdminSetlist onBack={goHome} onSessionExpired={onSessionExpired} />;
  if (section !== 'reservations' && section !== 'teams') return <Navigate to="/admin" replace />;
  return (
    <AdminShell>
      <div className="[&_button:disabled]:opacity-50 [&_button]:cursor-pointer [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-[#ded9d0] [&_input]:bg-white [&_input]:px-3 [&_input]:py-2">
        {section === 'reservations' ? <Reservations onBack={goHome} onSessionExpired={onSessionExpired} trackWrite={trackWrite}
          waitingForSave={pendingWrites > 0} onPaymentSaved={applyPayment} onReservationSaved={invalidateHome} /> : <>
            <AdminHeader title="팀 수정 링크" onBack={goHome} />
            <TeamLinks onSessionExpired={onSessionExpired} />
          </>}
      </div>
    </AdminShell>
  );
}

function AdminHome({ onOpen, onSessionExpired, waitingForSave, items, onLoad }: {
  onOpen: (tab: AdminSection) => void;
  onSessionExpired: () => void;
  waitingForSave: boolean;
  items: AdminReservation[] | null;
  onLoad: (items: AdminReservation[]) => void;
}) {
  const [error, setError] = useState('');
  useEffect(() => {
    if (waitingForSave) return;
    let request: AbortController | undefined;
    function reload() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      getReservations('', controller.signal)
        .then(({ items }) => {
          if (controller.signal.aborted) return;
          onLoad(items);
          setError('');
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          if (isSessionError(err)) onSessionExpired();
          else setError('예매 현황을 불러오지 못했어요.');
        });
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) reload();
    }
    reload();
    window.addEventListener('pageshow', onPageShow);
    return () => {
      request?.abort();
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [onLoad, onSessionExpired, waitingForSave]);

  const currentItems = waitingForSave ? null : items;
  const stats = [
    { label: '총 예매 인원', value: currentItems?.reduce((sum, item) => sum + item.ticketCount, 0) },
    { label: '입금 확인', value: currentItems?.filter((item) => item.status === '입금확인').reduce((sum, item) => sum + item.ticketCount, 0) },
    { label: '문자 실패', value: currentItems?.filter((item) => item.smsStatus === '실패').length },
  ];

  return (
    <AdminShell>
      <div className="px-1 pt-3">
        <header className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-extrabold tracking-[.2em] text-[#b8361f]">{CONCERT.title} {CONCERT.titleHanja}</p>
            <h1 className="mt-0.5 text-2xl font-black">관리자 페이지</h1>
          </div>
          <span className="rounded-xl bg-[#17161a] px-3 py-1.5 text-xs font-black text-white">EDIT 권한</span>
        </header>
        <p className="admin-muted mt-1">들불 · {CONCERT.showStartDateLabel} · {CONCERT.venue}</p>
        <dl className="mt-[18px] grid grid-cols-3 gap-2">
          {stats.map(({ label, value }, index) => (
            <div key={label} className="admin-card flex flex-col-reverse gap-1 px-[13px] py-3.5">
              <dt className="text-xs font-bold text-[#5b5960]">{label}</dt>
              <dd className={`text-[24px] font-black tabular-nums ${index === 2 ? 'text-[#b8361f]' : ''}`}>{value?.toLocaleString('ko-KR') ?? '—'}</dd>
            </div>
          ))}
        </dl>
        {error && <p role="alert" className="admin-error mt-2">{error}</p>}
        <h2 className="mb-2.5 mt-[26px] text-[13px] font-extrabold text-[#5b5960]">예매</h2>
        <div className="admin-card divide-y divide-[#f1eee8]">
          <HomeMenu icon="ticket" title="예매 관리" description="조회 · 입금 확인 · 수정 · 삭제" onClick={() => onOpen('reservations')} />
          <HomeMenu icon="message" title="문자 관리" description="예매 확인 문자 · CoolSMS" onClick={() => onOpen('sms')} />
        </div>
        <h2 className="mb-2.5 mt-[22px] text-[13px] font-extrabold text-[#5b5960]">공연 당일</h2>
        <div className="admin-card">
          <HomeMenu icon="next" title="곡 넘기기" description="공연 진행 곡 변경" onClick={() => onOpen('setlist')} />
        </div>
        <button type="button" className="mt-5 px-1 text-[13px] font-bold text-[#5b5960] underline" onClick={() => onOpen('teams')}>팀 수정 링크</button>
      </div>
    </AdminShell>
  );
}

function HomeMenu({ icon, title, description, onClick }: {
  icon: 'ticket' | 'message' | 'next';
  title: string;
  description: string;
  onClick?: () => void;
}) {
  const colors = { ticket: 'bg-[#fbe9e4] text-[#b8361f]', message: 'bg-[#e7f0fb] text-[#1c5c9f]', next: 'bg-[#17161a] text-white' };
  return (
    <button type="button" disabled={!onClick} onClick={onClick}
      className="grid w-full grid-cols-[40px_minmax(0,1fr)_16px] items-center gap-3 px-4 py-3.5 text-left enabled:cursor-pointer enabled:hover:bg-[#faf9f5]">
      <span className={`grid h-10 w-10 place-items-center rounded-xl ${colors[icon]}`}><AdminIcon name={icon} /></span>
      <span>
        <b className="block text-[15px]">{title}</b>
        <span className="admin-muted block">{description}</span>
      </span>
      <span className="text-[#8a8890]"><AdminIcon name="right" size={16} /></span>
    </button>
  );
}

function isSessionError(err: unknown) {
  return err instanceof ApiError && (err.status === 401 || err.status === 403);
}

type TrackWrite = <T>(write: () => Promise<T>) => Promise<T>;

const PAYMENT_FILTERS: readonly ('전체' | PayMethod)[] = ['전체', '네이버페이', '카카오페이', '계좌이체'];

function Reservations({ onBack, onSessionExpired, trackWrite, waitingForSave, onPaymentSaved, onReservationSaved }: {
  onBack: () => void;
  onSessionExpired: () => void;
  trackWrite: TrackWrite;
  waitingForSave: boolean;
  onPaymentSaved: (item: AdminReservation) => void;
  onReservationSaved: () => void;
}) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<AdminReservation[] | null>(null);
  const [editor, setEditor] = useState<{ item: AdminReservation; deleting: boolean } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [updatingPayment, setUpdatingPayment] = useState<number | null>(null);
  const [view, setView] = useState<'info' | 'entry'>('info');
  const [paymentMethod, setPaymentMethod] = useState<'전체' | PayMethod>('전체');
  const [pendingOnly, setPendingOnly] = useState(false);
  const newestFirst = items ? [...items].reverse() : [];
  const visibleItems = view === 'info' ? newestFirst.filter((item) =>
    (paymentMethod === '전체' || item.payMethod === paymentMethod) &&
    (!pendingOnly || item.status === '입금대기'),
  ) : newestFirst;
  const total = items?.reduce((sum, item) => sum + item.ticketCount, 0);
  const paid = items?.reduce((sum, item) => sum + (item.status === '입금확인' ? item.ticketCount : 0), 0);
  const entered = items?.reduce((sum, item) => sum + item.enteredCount, 0);
  const detail = total === undefined ? undefined
    : `${query ? '검색 결과' : '총 예매 인원'} ${total}명 · ${view === 'info' ? `입금 확인 ${paid}명` : `입장 ${entered}명`}`;

  useEffect(() => {
    if (waitingForSave) return;
    const controller = new AbortController();
    getReservations(query, controller.signal)
      .then(({ items }) => {
        if (controller.signal.aborted) return;
        setItems(items);
        setError('');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (isSessionError(err)) onSessionExpired();
        else setError(err instanceof Error ? err.message : '예매를 불러오지 못했어요.');
      });
    return () => controller.abort();
  }, [query, revision, onSessionExpired, waitingForSave]);

  function refresh() {
    if (waitingForSave) return;
    setItems(null);
    setError('');
    setRevision((current) => current + 1);
  }

  async function togglePayment(item: AdminReservation) {
    if (updatingPayment !== null) return;
    setUpdatingPayment(item.id);
    setNotice('');
    try {
      const updated = await trackWrite(async () => {
        const saved = await setPaymentStatus(item.id, item.status === '입금확인' ? '입금대기' : '입금확인');
        onPaymentSaved(saved);
        return saved;
      });
      setItems((previous) => previous?.map((entry) => entry.id === updated.id ? updated : entry) ?? null);
    } catch (err) {
      if (isSessionError(err)) onSessionExpired();
      else setNotice(err instanceof Error ? err.message : '입금 상태를 변경하지 못했어요.');
    } finally {
      setUpdatingPayment(null);
    }
  }

  return (
    <>
      <AdminHeader title="예매 관리" detail={detail} onBack={onBack} onRefresh={refresh} beforeRefresh={view === 'info' && (
        <button type="button" aria-pressed={pendingOnly} onClick={() => setPendingOnly((current) => !current)}
          className="h-8 shrink-0 whitespace-nowrap rounded-lg border border-[#dedbd3] bg-white px-2 text-[11px] font-bold text-[#504d4a] aria-pressed:border-[#17161a] aria-pressed:bg-[#17161a] aria-pressed:text-white">
          입금대기만
        </button>
      )} />
      <form className="admin-field mb-3 flex items-center !p-0" onSubmit={(event) => {
        event.preventDefault();
        setQuery(search.trim());
        setEditor(null);
        setNotice('');
        refresh();
      }}>
        <button type="submit" className="grid h-11 w-9 shrink-0 place-items-center text-[#5b5960]" aria-label="검색">
          <AdminIcon name="search" size={16} />
        </button>
        <input type="search" className="!border-0 !bg-transparent !pl-0 text-sm" aria-label="예매자 검색" placeholder="이름 또는 전화번호로 검색" value={search}
          onChange={(event) => setSearch(event.target.value)} />
      </form>
      <div className="admin-segments mb-3">
        <button type="button" aria-pressed={view === 'info'} onClick={() => setView('info')}>예매 정보</button>
        <button type="button" aria-pressed={view === 'entry'} onClick={() => setView('entry')}>문자 · 입장</button>
      </div>
      {view === 'info' && (
        <div role="group" aria-label="결제수단 필터" className="mb-3 flex flex-wrap gap-1.5">
          {PAYMENT_FILTERS.map((method) => (
            <button key={method} type="button" aria-pressed={paymentMethod === method} onClick={() => setPaymentMethod(method)}
              className="min-h-8 rounded-full border border-[#dedbd3] bg-white px-2.5 text-xs font-bold text-[#504d4a] aria-pressed:border-[#17161a] aria-pressed:bg-[#17161a] aria-pressed:text-white">
              {method}
            </button>
          ))}
        </div>
      )}
      {notice && <p role="status" className="mb-3">{notice}</p>}
      {error ? (
        <div role="alert" className="admin-error space-y-2"><p>{error}</p><button className="admin-button" onClick={refresh}>다시 불러오기</button></div>
      ) : items === null ? (
        <p role="status">예매를 불러오는 중…</p>
      ) : visibleItems.length === 0 ? (
        <p>검색 조건에 맞는 예매가 없어요.</p>
      ) : view === 'info' ? (
        <div className="admin-card overflow-x-auto">
          <table className="admin-table admin-reservation-table min-w-[318px]">
                <colgroup><col className="w-[37px]" /><col /><col className="w-[91px]" /><col className="w-[27px]" /><col className="w-[47px]" /><col className="w-[72px]" /></colgroup>
                <thead><tr><th>입금</th><th>이름</th><th>전화번호</th><th className="text-center">인원</th><th>예매 시각</th><th className="text-right">관리</th></tr></thead>
                <tbody>
                  {visibleItems.map((item) => (
                    <tr key={item.id}>
                      <td><input type="checkbox" checked={item.status === '입금확인'} aria-label={`${item.name} 입금 확인`}
                        disabled={updatingPayment !== null} onChange={() => void togglePayment(item)} className="!w-auto accent-[#1f7a45]" /></td>
                      <td className="wrap-anywhere">
                        <span className="block font-bold">{item.name}</span>
                        {item.payMethod && <span className="mt-0.5 block text-[11px] text-[#5b5960]">{item.payMethod}</span>}
                      </td>
                      <td className="whitespace-nowrap">{formatPhone(item.phone)}</td>
                      <td className="text-center">{item.ticketCount}</td>
                      <td className="whitespace-pre-line text-[#5b5960]">{formatAdminTimestamp(item.createdAt, '\n')}</td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          <button type="button" className="admin-icon-button admin-table-action" aria-label={`${item.name} 예매 수정`}
                            disabled={waitingForSave || updatingPayment !== null} onClick={() => setEditor({ item, deleting: false })}><AdminIcon name="edit" size={14} /></button>
                          <button type="button" className="admin-icon-button admin-table-action text-[#b8361f]" aria-label={`${item.name} 예매 삭제`}
                            disabled={waitingForSave || updatingPayment !== null} onClick={() => setEditor({ item, deleting: true })}><AdminIcon name="trash" size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
          </table>
        </div>
      ) : <ReservationEntryTable key={revision} items={visibleItems} onSessionExpired={onSessionExpired} />}
      {editor && <ReservationEditor key={editor.item.id} item={editor.item} deleteOnly={editor.deleting}
        onClose={() => setEditor(null)} onSessionExpired={onSessionExpired}
        trackWrite={trackWrite} onReservationSaved={onReservationSaved}
        onSaved={(message, deletedId) => {
          setNotice(message);
          setEditor(null);
          if (deletedId !== undefined) {
            setItems((previous) => previous?.filter((item) => item.id !== deletedId) ?? null);
            setError('');
            setRevision((current) => current + 1);
            return;
          }
          refresh();
        }} />}
    </>
  );
}

function formatAdminTimestamp(value?: string, separator = ' ') {
  return value ? value.slice(5, 16).replace('-', '.').replace('T', separator) : '—';
}

const ENTRY_PAGE_SIZE = 15;
const SMS_BADGES = {
  발송완료: { label: '발송', color: 'bg-[#e0f1e7] text-[#176640]' },
  실패: { label: '실패', color: 'bg-[#fae3de] text-[#a92d19]' },
  미발송: { label: '미발송', color: 'bg-[#eceae5] text-[#504d4a]' },
};

function ReservationEntryTable({ items, onSessionExpired }: {
  items: AdminReservation[];
  onSessionExpired: () => void;
}) {
  const [page, setPage] = useState(0);
  const lastPage = Math.max(0, Math.ceil(items.length / ENTRY_PAGE_SIZE) - 1);
  const currentPage = Math.min(page, lastPage);
  const rows = items.slice(currentPage * ENTRY_PAGE_SIZE, (currentPage + 1) * ENTRY_PAGE_SIZE);
  return (
    <>
      <div className="admin-card overflow-x-auto">
        <table className="admin-table admin-reservation-table min-w-[280px]">
          <colgroup><col /><col className="w-[31%]" /><col className="w-[19%]" /><col className="w-[24%]" /></colgroup>
          <thead><tr><th>이름</th><th>문자 발송 시각</th><th>문자</th><th className="text-right">입장</th></tr></thead>
          <tbody>
            {rows.map((item) => (
              <ReservationEntryRow key={`${item.id}-${item.smsStatus}`} item={item} onSessionExpired={onSessionExpired} />
            ))}
          </tbody>
        </table>
      </div>
      {lastPage > 0 && <nav aria-label="문자·입장 목록 페이지" className="admin-muted mt-3 flex items-center justify-center gap-3">
        <button type="button" className="admin-icon-button" aria-label="이전 페이지" disabled={currentPage === 0}
          onClick={() => setPage(currentPage - 1)}><AdminIcon name="back" size={14} /></button>
        <span>{currentPage + 1} / {lastPage + 1}</span>
        <button type="button" className="admin-icon-button" aria-label="다음 페이지" disabled={currentPage === lastPage}
          onClick={() => setPage(currentPage + 1)}><AdminIcon name="right" size={14} /></button>
      </nav>}
    </>
  );
}

function ReservationEntryRow({ item, onSessionExpired }: {
  item: AdminReservation;
  onSessionExpired: () => void;
}) {
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [logError, setLogError] = useState(false);
  useEffect(() => {
    if (item.smsStatus === '미발송') return;
    const controller = new AbortController();
    getTicketMessageLogs(item.id, controller.signal)
      .then((logs) => {
        if (!controller.signal.aborted) setSentAt(logs.find((log) => log.status === item.smsStatus)?.sentAt ?? '');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (isSessionError(err)) onSessionExpired();
        else setLogError(true);
      });
    return () => controller.abort();
  }, [item.id, item.smsStatus, onSessionExpired]);

  const badge = SMS_BADGES[item.smsStatus];
  return (
    <tr>
      <td className="wrap-anywhere font-bold">{item.name}</td>
      <td className="whitespace-nowrap text-[#5b5960]">
        {item.smsStatus === '미발송' ? '—' : logError ? '조회 실패' : sentAt === null ? '…' : formatAdminTimestamp(sentAt)}
      </td>
      <td><span className={`inline-flex whitespace-nowrap rounded-full px-1.5 py-0.5 font-bold ${badge.color}`}>{badge.label}</span></td>
      <td>
        <div className="flex items-center justify-end gap-1.5">
          <span aria-hidden="true" className="h-[5px] w-7 overflow-hidden rounded-full bg-[#eae7de]">
            <span className="block h-full rounded-full bg-[#17161a]"
              style={{ width: `${item.ticketCount ? Math.min(100, item.enteredCount / item.ticketCount * 100) : 0}%` }} />
          </span>
          <span className="whitespace-nowrap font-bold tabular-nums">{item.enteredCount}/{item.ticketCount}</span>
        </div>
      </td>
    </tr>
  );
}

function ReservationEditor({ item, deleteOnly, onClose, onSaved, onSessionExpired, trackWrite, onReservationSaved }: {
  item: AdminReservation;
  deleteOnly: boolean;
  onClose: () => void;
  onSaved: (message: string, deletedId?: number) => void;
  onSessionExpired: () => void;
  trackWrite: TrackWrite;
  onReservationSaved: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [phone, setPhone] = useState(item.phone);
  const [count, setCount] = useState(String(item.ticketCount));
  const [enteredCount, setDraftEnteredCount] = useState(item.enteredCount);
  const [savedItem, setSavedItem] = useState(item);
  const [ticketReissued, setTicketReissued] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const paid = item.status === '입금확인';
  const quantity = Number(count);
  const phoneDigits = phone.replace(/[-\s]/g, '');
  const phoneChanged = phoneDigits !== savedItem.phone.replace(/[-\s]/g, '');

  function closeEditor() {
    if (savedItem === item) onClose();
    else onSaved(ticketReissued ? '일부 변경사항이 저장됐어요. 변경된 번호로 티켓 문자를 다시 보내 주세요.' : '일부 변경사항이 저장됐어요.');
  }

  async function mutate(action: () => Promise<string>) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const message = await trackWrite(async () => {
        const result = await action();
        onReservationSaved();
        return result;
      });
      onSaved(message, deleteOnly ? item.id : undefined);
    } catch (err) {
      if (isSessionError(err)) onSessionExpired();
      else setError(err instanceof Error ? err.message : '예매 처리 중 문제가 발생했어요.');
    } finally {
      setPending(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields: Partial<ReservationEdit> = {};
    const nextName = name.trim();
    if (!nextName || !/^01[016789]\d{7,8}$/.test(phoneDigits)) {
      setError('예매자 이름과 전화번호를 확인해 주세요.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99 || enteredCount > quantity) {
      setError('수량은 1~99매이며 입장 인원 이상이어야 해요.');
      return;
    }
    if (nextName !== savedItem.name) fields.name = nextName;
    if (phoneChanged) fields.phone = phoneDigits;
    if (quantity !== savedItem.ticketCount) fields.ticketCount = quantity;
    const entryChanged = enteredCount !== savedItem.enteredCount;
    if (!Object.keys(fields).length && !entryChanged) {
      setError('변경된 내용이 없어요.');
      return;
    }
    void mutate(async () => {
      let reissued = ticketReissued;
      const decreaseEntryFirst = quantity < savedItem.enteredCount;
      async function saveEntryCount() {
        const result = await setEnteredCount(item.id, enteredCount);
        setSavedItem((previous) => ({ ...previous, enteredCount: result.enteredCount }));
        onReservationSaved();
      }
      if (entryChanged && decreaseEntryFirst) await saveEntryCount();
      if (Object.keys(fields).length) {
        const result = await updateReservation(item.id, fields);
        reissued ||= result.tokenReissued;
        setTicketReissued(reissued);
        setSavedItem((previous) => ({ ...previous, ...fields, totalPrice: result.totalPrice }));
        onReservationSaved();
      }
      if (entryChanged && !decreaseEntryFirst) await saveEntryCount();
      return reissued ? '예매 정보를 수정했어요. 전화번호가 변경되어 새 티켓 문자를 보내야 해요.' : '예매 정보를 수정했어요.';
    });
  }

  if (deleteOnly) {
    return (
      <AdminSheet title={`${item.name}님의 예매를 삭제할까요?`} onClose={closeEditor} pending={pending} centered centerIcon="trash">
        <p className="admin-muted">삭제하면 되돌릴 수 없어요.</p>
        <dl className="my-4 space-y-1 rounded-xl bg-[#f4f2ed] px-3.5 py-3 text-[13px]">
          <div className="grid grid-cols-[64px_1fr]"><dt className="admin-muted">수량</dt><dd className="font-bold">{item.ticketCount}매</dd></div>
          <div className="grid grid-cols-[64px_1fr]"><dt className="admin-muted">전화번호</dt><dd className="font-bold">{formatPhone(item.phone)}</dd></div>
          <div className="grid grid-cols-[64px_1fr]"><dt className="admin-muted">입금</dt><dd className="font-bold">{paid ? '확인됨' : '대기 중'}</dd></div>
        </dl>
        {paid && <p className="admin-muted mb-3">환불할 금액은 {won(item.totalPrice)}이에요. 송금을 완료한 뒤 삭제해 주세요.</p>}
        {error && <p role="alert" className="admin-error mb-3">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="admin-button min-h-12" disabled={pending} onClick={closeEditor}>취소</button>
          <button type="button" className="admin-button admin-button-danger min-h-12" disabled={pending} onClick={() => void mutate(async () => {
            const { deleted } = await cancelReservation(item.id);
            if (!deleted) throw new Error('예매 삭제를 확인하지 못했어요.');
            return '예매를 삭제했어요.';
          })}>{pending ? '삭제 중…' : '삭제'}</button>
        </div>
      </AdminSheet>
    );
  }

  return (
    <AdminSheet title="예매 수정" onClose={closeEditor} pending={pending} showClose>
      <form onSubmit={save}>
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2.5 text-[13px] font-bold">
            <label className="block">이름<input className="admin-field mt-1 font-normal" autoComplete="off" value={name} maxLength={50}
              required onChange={(event) => setName(event.target.value)} /></label>
            <label className="block">수량<input className="admin-field mt-1 font-normal" type="number" min={1} max={99} required
              value={count} onChange={(event) => setCount(event.target.value)} /></label>
          </div>
          <div>
            <label className="block text-[13px] font-bold">전화번호<input className={`admin-field mt-1 font-normal ${phoneChanged ? '!border-[#b8361f]' : ''}`}
              type="tel" autoComplete="off" value={phone} required onChange={(event) => setPhone(event.target.value)} /></label>
            {phoneChanged && <p className="admin-error mt-1.5 font-bold">저장하면 문자 상태가 ‘미발송’으로 돌아가요.</p>}
          </div>
          <div>
            <p id="edit-entered-label" className="mb-1 text-[13px] font-bold">입장 인원</p>
            <div className="flex items-center gap-2.5">
              <div role="group" aria-labelledby="edit-entered-label" className="grid grid-cols-[40px_46px_40px] items-center rounded-xl border border-[#ded9d0] bg-white text-center font-bold">
                <button type="button" aria-label="입장 인원 줄이기" disabled={enteredCount === 0}
                  className="h-11 disabled:opacity-40" onClick={() => setDraftEnteredCount(enteredCount - 1)}>−</button>
                <output aria-live="polite">{enteredCount}</output>
                <button type="button" aria-label="입장 인원 늘리기" disabled={enteredCount >= Math.min(99, quantity)}
                  className="h-11 disabled:opacity-40" onClick={() => setDraftEnteredCount(enteredCount + 1)}>+</button>
              </div>
              <span className="admin-muted">/ {count || '—'}명 입장</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="admin-button min-h-12" onClick={closeEditor}>취소</button>
            <button className="admin-button admin-button-primary min-h-12">{pending ? '저장 중…' : '저장'}</button>
          </div>
        </fieldset>
      </form>
      {error && <p role="alert" className="admin-error mt-2">{savedItem !== item ? '일부 변경사항이 저장됐어요. ' : ''}{error}</p>}
    </AdminSheet>
  );
}

function TeamLinks({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [teams, setTeams] = useState<TeamLink[] | null>(null);
  const [error, setError] = useState('');
  const [copyFeedback, setCopyFeedback] = useState<{ id: number; copied: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    getTeamLinks()
      .then((links) => { if (active) setTeams(links); })
      .catch((err: unknown) => {
        if (!active) return;
        if (isSessionError(err)) onSessionExpired();
        else setError(err instanceof Error ? err.message : '팀 목록을 불러오지 못했어요.');
      });
    return () => { active = false; };
  }, [onSessionExpired]);

  if (error) return <p role="alert">{error}</p>;
  if (!teams) return <p role="status">팀 목록을 불러오는 중…</p>;
  if (!teams.length) return <p>등록된 팀이 없어요.</p>;

  async function copyLink(team: TeamLink) {
    let copied: boolean;
    try {
      const clipboard = navigator.clipboard;
      copied = clipboard ? await clipboard.writeText(team.editUrl).then(() => true, () => false) : false;
      if (!copied) copied = copyFromSelection(team.editUrl);
    } catch {
      copied = false;
    }
    setCopyFeedback({ id: team.id, copied });
  }

  return (
    <>
      <p className="admin-muted mb-3">등록된 팀 {teams.length}개 · 링크는 각 팀 대표자에게만 전달해 주세요.</p>
      <ul className="grid gap-3">
        {teams.map((team) => (
          <li key={team.id} className="admin-card p-4">
            <p className="font-bold">{team.title}</p>
            <p className="admin-muted mb-2">{team.artist}</p>
            <div className="flex items-center gap-3">
              <button type="button" className="admin-button" onClick={() => void copyLink(team)}>링크 복사</button>
              <a href={team.editUrl} rel="noreferrer" className="text-[#b8361f] underline">열기</a>
            </div>
            {copyFeedback?.id === team.id && (copyFeedback.copied ? (
              <p role="status" className="mt-2 text-sm">링크를 복사했어요.</p>
            ) : (
              <label className="mt-2 block text-sm">
                <span role="status">아래 링크를 길게 눌러 복사해 주세요.</span>
                <input className="admin-field mt-1 w-full" type="text" readOnly value={team.editUrl}
                  onFocus={(event) => event.currentTarget.select()} />
              </label>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}

function copyFromSelection(text: string) {
  const input = document.createElement('textarea');
  const previousFocus = document.activeElement;
  input.value = text;
  input.readOnly = true;
  input.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.append(input);
  try {
    input.focus({ preventScroll: true });
    input.select();
    return document.execCommand('copy');
  } finally {
    input.remove();
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
  }
}
