import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError } from '../api/concert';
import { confirmStaffEntry, getStaffTicket, login, type StaffEntryRecord, type StaffTicketStatus } from '../api/management';
import { AdminIcon, AdminLogin, AdminSheet, AdminShell } from '../components/AdminShell';

type View =
  | { kind: 'loading' }
  | { kind: 'login' }
  | { kind: 'scan' }
  | { kind: 'error'; message: string }
  | { kind: 'ticket'; ticket: StaffTicketStatus };

function needsLogin(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

export default function StaffTicket() {
  const { ticketToken = '' } = useParams();
  return <StaffEntry key={ticketToken} token={ticketToken} />;
}

function StaffEntry({ token }: { token: string }) {
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [revision, setRevision] = useState(0);
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [count, setCount] = useState(1);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getStaffTicket(token, controller.signal).then((ticket) => {
      if (controller.signal.aborted) return;
      setCount(1);
      setView({ kind: 'ticket', ticket });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (needsLogin(error)) setView({ kind: 'login' });
      else setView({ kind: 'error', message: error instanceof Error ? error.message : '티켓을 불러오지 못했어요.' });
    });
    return () => controller.abort();
  }, [token, revision]);

  function reloadTicket() {
    setView({ kind: 'loading' });
    setRevision((previous) => previous + 1);
  }

  async function signIn(password: string) {
    if (loggingIn) return false;
    setLoggingIn(true);
    setLoginError('');
    try {
      await login('스태프', password);
      reloadTicket();
      return true;
    } catch (error) {
      setLoginError(needsLogin(error) ? '비밀번호가 맞지 않아요.' : error instanceof Error ? error.message : '로그인에 실패했어요.');
      return false;
    } finally {
      setLoggingIn(false);
    }
  }

  async function enter() {
    if (!confirming || submitting || view.kind !== 'ticket' || !view.ticket.canEnter || count < 1 || count > view.ticket.remaining) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const { enteredCount, remaining, entries } = await confirmStaffEntry(token, count);
      const summary = { name: view.ticket.name, ticketCount: enteredCount + remaining, enteredCount, remaining,
        entries: entries ?? view.ticket.entries };
      const updated: StaffTicketStatus = remaining > 0
        ? { ...summary, canEnter: true }
        : { ...summary, canEnter: false, reason: 'ALL_ENTERED' };

      setCount(1);
      setView({ kind: 'ticket', ticket: updated });
      setNotice({ message: `${count}명 입장 처리했어요.`, error: false });

      if (entries === undefined) {
        // Older backends may only return history when all attendees have entered.
        void getStaffTicket(token).then((ticket) => {
          if ((!ticket.canEnter && ticket.reason === 'NOT_FOUND') || ticket.enteredCount !== enteredCount ||
              ticket.remaining !== remaining || !ticket.entries) return;
          setView((current) => current.kind === 'ticket' && current.ticket === updated
            ? { kind: 'ticket', ticket: { ...updated, entries: ticket.entries } }
            : current);
        }).catch(() => {});
      }
      return;
    } catch (error) {
      if (needsLogin(error)) {
        setLoginError('스태프 비밀번호로 다시 로그인해 주세요.');
        setView({ kind: 'login' });
        return;
      }
      const message = error instanceof ApiError && error.status > 0 && error.status < 500
        ? error.message : '입장 처리 결과를 확인하지 못했어요. 갱신된 인원을 확인해 주세요.';
      setNotice({ message, error: true });
    } finally {
      setSubmitting(false);
      setConfirming(false);
    }
    reloadTicket();
  }

  if (view.kind === 'login') return <AdminLogin staff error={loginError} pending={loggingIn} onLogin={signIn} />;

  return (
    <AdminShell pageClassName="flex max-w-[390px] flex-col px-5 pt-[max(44px,env(safe-area-inset-top))] pb-0">
      <header className="mb-6 flex items-end justify-between gap-3 px-1">
        <div>
          <span className="inline-flex h-[22px] items-center rounded-full bg-[#17161a] px-2 text-[10px] font-black leading-none text-white">STAFF</span>
          <h1 className="mt-3 text-2xl leading-8 font-black">입장 확인</h1>
          <p className="admin-muted mt-0.5 leading-5">26-2 들불 정기공연 설야</p>
        </div>
        {view.kind === 'ticket' && !view.ticket.canEnter && view.ticket.reason === 'NOT_PAID' && <button type="button" className="admin-icon-button h-9 w-9" aria-label="티켓 새로고침"
          disabled={submitting} onClick={() => { setNotice(null); reloadTicket(); }}><AdminIcon name="refresh" size={16} /></button>}
      </header>
      {notice && <p role={notice.error ? 'alert' : 'status'} className={`mb-3 rounded-xl px-4 py-3 text-sm font-bold ${notice.error ? 'bg-[#fae5e0] text-[#a92d19]' : 'bg-[#e0f1e7] text-[#176640]'}`}>{notice.message}</p>}
      {view.kind === 'loading' && <p role="status" className="admin-muted px-1">티켓을 확인하는 중…</p>}
      {view.kind === 'scan' && <section className="mt-14 text-center" aria-labelledby="staff-next-scan">
        <h2 id="staff-next-scan" className="text-xl font-black">다음 QR을 스캔해 주세요</h2>
        <p role="status" className="admin-muted mt-2 leading-5">휴대폰 기본 카메라에서 관객의 QR을 찍고 링크를 열어 주세요.</p>
      </section>}
      {view.kind === 'error' && <div className="admin-card p-5">
        <p role="alert" className="admin-error">{view.message}</p>
        <button type="button" className="admin-button mt-3" onClick={reloadTicket}>다시 조회</button>
      </div>}
      {view.kind === 'ticket' && <TicketDetails ticket={view.ticket} count={count} onCount={setCount} submitting={submitting}
        onEnter={() => setConfirming(true)} onScanAgain={() => { setNotice(null); setView({ kind: 'scan' }); }} />}
      {confirming && view.kind === 'ticket' && view.ticket.canEnter && (
        <AdminSheet centered pending={submitting} title={`${count}명 입장 처리할까요?`}
          eyebrow={`${view.ticket.name}님 · ${view.ticket.ticketCount}매`} onClose={() => setConfirming(false)}
          className="w-[min(calc(100%_-_48px),342px)] rounded-[22px] px-5 pt-6 pb-5 text-center [&_h2]:w-full">
          <p className="admin-muted">처리 후 {view.ticket.enteredCount + count} / {view.ticket.ticketCount}명 입장</p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" className="admin-button min-h-12" disabled={submitting} onClick={() => setConfirming(false)}>취소</button>
            <button type="button" className="admin-button admin-button-primary min-h-12" disabled={submitting} onClick={() => void enter()}>
              {submitting ? '처리 중…' : '입장'}
            </button>
          </div>
        </AdminSheet>
      )}
    </AdminShell>
  );
}

function TicketDetails({ ticket, count, onCount, submitting, onEnter, onScanAgain }: {
  ticket: StaffTicketStatus;
  count: number;
  onCount: (count: number) => void;
  submitting: boolean;
  onEnter: () => void;
  onScanAgain: () => void;
}) {
  if (!ticket.canEnter) {
    if (ticket.reason === 'NOT_FOUND') {
      return (
        <section role="alert" className="mt-14 px-2 text-center">
          <span aria-hidden="true" className="mx-auto grid size-24 place-items-center rounded-full bg-[#fff0dc] text-[32px] leading-none font-black text-[#b45309]">!</span>
          <h2 className="mt-5 text-xl font-black text-[#9d310c]">존재하지 않는 예매예요</h2>
          <p className="admin-muted mt-2 leading-6">취소되었거나 잘못된 QR이에요.<br />관리자에게 확인해 주세요.</p>
        </section>
      );
    }
    if (ticket.reason === 'ALL_ENTERED') return <AllEntered ticket={ticket} onScanAgain={onScanAgain} />;
  }

  const paid = ticket.canEnter;
  const atLimit = count >= ticket.remaining;
  const progress = Math.min(100, ticket.enteredCount / Math.max(1, ticket.ticketCount) * 100);
  return (
    <>
      <section className="admin-card rounded-[20px] p-5" aria-labelledby="staff-ticket-name">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 id="staff-ticket-name" className="wrap-anywhere text-xl leading-7 font-black">{ticket.name}님</h2>
            <p className="admin-muted mt-0.5">{ticket.ticketCount}매 예매</p>
          </div>
          <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-1 text-[11px] leading-none font-extrabold ${paid ? 'bg-[#e0f1e7] text-[#176640]' : 'bg-[#fae5e0] text-[#a92d19]'}`}>
            {paid && <AdminIcon name="check" size={11} />}{paid ? '입금 확인' : '입금 대기'}
          </span>
        </div>
        <div aria-hidden="true" className="mt-4 flex gap-1">
          {ticket.ticketCount <= 10 ? Array.from({ length: ticket.ticketCount }, (_, index) => (
            <span key={index} className={`h-2 flex-1 rounded-full ${index < ticket.enteredCount ? 'bg-[#17161a]' : 'bg-[#ebe7df]'}`} />
          )) : <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#ebe7df]">
            <div className="h-full rounded-full bg-[#17161a]" style={{ width: `${progress}%` }} />
          </div>}
        </div>
        <p className="admin-muted mt-2">지금까지 {ticket.enteredCount} / {ticket.ticketCount}명 입장</p>
      </section>
      {ticket.canEnter ? (
        <form className="mt-7 flex flex-1 flex-col" onSubmit={(event) => { event.preventDefault(); onEnter(); }}>
          <p id="staff-entry-count" className="text-center text-[13px] font-bold text-[#5b5960]">이번에 입장할 인원</p>
          <div role="group" aria-labelledby="staff-entry-count" className="mt-4 flex items-center justify-center gap-4 text-center">
            <button type="button" className="grid size-16 shrink-0 place-items-center rounded-full border border-[#ded9d0] bg-white text-2xl font-bold disabled:border-transparent disabled:bg-[#ece8e0] disabled:text-[#929099]"
              aria-label="인원 줄이기" disabled={submitting || count <= 1} onClick={() => onCount(count - 1)}>−</button>
            <output aria-label="이번에 입장할 인원" className="min-w-16 text-[52px] leading-none font-black tabular-nums">{count}</output>
            <button type="button" className="grid size-16 shrink-0 place-items-center rounded-full border border-[#ded9d0] bg-white text-2xl font-bold disabled:border-transparent disabled:bg-[#ece8e0] disabled:text-[#929099]"
              aria-label="인원 늘리기" disabled={submitting || atLimit} onClick={() => onCount(count + 1)}>+</button>
          </div>
          <p role="status" className="mt-3 min-h-5 text-center text-xs font-bold text-[#b8361f]">
            {atLimit && (ticket.enteredCount === 0 ? `예매 인원(${ticket.ticketCount}명)을 넘을 수 없어요.` : `남은 인원(${ticket.remaining}명)을 넘을 수 없어요.`)}
          </p>
          <EntryHistory entries={ticket.entries} />
          <div className="sticky bottom-0 mt-auto bg-[#f4f2ed] pt-6 pb-[max(24px,env(safe-area-inset-bottom))]">
            <button className="admin-button admin-button-primary min-h-[58px] w-full rounded-[14px] text-base" disabled={submitting}>{submitting ? '입장 처리 중…' : `${count}명 입장 처리`}</button>
          </div>
        </form>
      ) : (
        <p role="alert" className="admin-error mt-4 px-1 font-bold">입금 확인 전인 예매예요.</p>
      )}
    </>
  );
}

function AllEntered({ ticket, onScanAgain }: {
  ticket: Extract<StaffTicketStatus, { reason: 'ALL_ENTERED' }>;
  onScanAgain: () => void;
}) {
  return (
    <>
      <section className="mt-10 px-2 text-center" aria-labelledby="staff-all-entered">
        <span aria-hidden="true" className="mx-auto grid size-24 place-items-center rounded-full bg-[#fae5e0] text-[46px] leading-none font-bold text-[#b8361f]">×</span>
        <p className="mt-5 text-sm font-bold">{ticket.name}님 · {ticket.enteredCount} / {ticket.ticketCount} 입장 완료</p>
        <h2 id="staff-all-entered" className="mt-1 text-xl font-black text-[#b8361f]">입장 가능 인원이 없어요</h2>
        <p className="admin-muted mt-1.5 leading-5">이미 모두 입장했어요. 관리자에게 문의해 주세요.</p>
      </section>
      <EntryHistory entries={ticket.entries} />
      <div className="sticky bottom-0 mt-auto bg-[#f4f2ed] pt-6 pb-[max(24px,env(safe-area-inset-bottom))]">
        <button type="button" className="admin-button admin-button-primary min-h-[50px] w-full rounded-[14px]" onClick={onScanAgain}>다시 스캔</button>
      </div>
    </>
  );
}

function EntryHistory({ entries }: { entries?: StaffEntryRecord[] }) {
  if (!entries?.length) return null;

  return (
    <section className="admin-card mt-6 px-4 py-3.5" aria-labelledby="staff-entry-history">
      <h2 id="staff-entry-history" className="mb-1.5 text-[13px] font-bold text-[#5b5960]">입장 기록</h2>
      <ul className="divide-y divide-[#f1eee8] text-sm">
        {entries.map(({ enteredAt, count }, index) => <li key={`${enteredAt}-${index}`} className="flex items-center justify-between gap-3 py-1.5">
          <time dateTime={enteredAt} className="tabular-nums">{enteredAt.slice(11, 16)}</time>
          <span className="font-bold">{count > 0 ? `${count}명 입장` : `${Math.abs(count)}명 입장 취소`}</span>
        </li>)}
      </ul>
    </section>
  );
}
