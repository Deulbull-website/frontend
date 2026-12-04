import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../api/concert';
import {
  getReservations, getSmsTemplate, getTicketMessageLogs, resendTicketMessage, sendTicketMessages,
  type AdminReservation, type SmsTemplate, type TicketMessageLog,
} from '../api/management';
import { AdminHeader, AdminIcon, AdminSheet, AdminShell } from '../components/AdminShell';
import { formatPhone } from '../lib/concert';

const STATUSES = ['미발송', '발송완료', '실패'] as const;
const FAILURE_PAGE_SIZE = 15;
const TEMPLATE_KEY = 'deulbull-admin-sms-template';
const TEMPLATE_FIELDS = ['이름', '인원', '티켓링크'] as const;

function readSavedTemplate(): SmsTemplate | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(TEMPLATE_KEY) ?? 'null') as Partial<SmsTemplate> | null;
    if (typeof saved?.subject === 'string' && typeof saved.text === 'string') return { subject: saved.subject, text: saved.text };
  } catch {
    // Storage may be unavailable in a private tab.
  }
}

function formatSmsTime(value: string) {
  return value.slice(5, 16).replace('-', '.').replace('T', ' ');
}

type SendAction = { type: 'batch' } | { type: 'resend'; recipient: AdminReservation };

export default function AdminSms({ onBack, onSessionExpired, waitingForSave, trackWrite, onSmsProcessed }: {
  onBack: () => void;
  onSessionExpired: () => void;
  waitingForSave: boolean;
  trackWrite: <T>(write: () => Promise<T>) => Promise<T>;
  onSmsProcessed: () => void;
}) {
  const [status, setStatus] = useState<AdminReservation['smsStatus']>('미발송');
  const [search, setSearch] = useState('');
  const [failurePage, setFailurePage] = useState(0);
  const [items, setItems] = useState<AdminReservation[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [loadingError, setLoadingError] = useState('');
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [action, setAction] = useState<SendAction | null>(null);
  const [history, setHistory] = useState<AdminReservation | null>(null);
  const [sending, setSending] = useState(false);
  const [template, setTemplate] = useState(readSavedTemplate);
  const [editingTemplate, setEditingTemplate] = useState(false);
  const [defaultTemplate, setDefaultTemplate] = useState<Awaited<ReturnType<typeof getSmsTemplate>>>();
  const [templateError, setTemplateError] = useState('');
  const needsTemplate = action !== null || editingTemplate;
  const activeTemplate = template ?? defaultTemplate;

  useEffect(() => {
    if (!needsTemplate || defaultTemplate) return;
    const controller = new AbortController();
    getSmsTemplate(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setDefaultTemplate(result);
        setTemplateError('');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onSessionExpired();
        else setTemplateError('기본 문자 내용을 불러오지 못했어요.');
      });
    return () => controller.abort();
  }, [needsTemplate, defaultTemplate, onSessionExpired]);

  useEffect(() => {
    if (waitingForSave) return;
    const controller = new AbortController();
    getReservations('', controller.signal)
      .then(({ items }) => {
        if (controller.signal.aborted) return;
        setItems(items.filter((item) => item.status === '입금확인'));
        setLoadingError('');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onSessionExpired();
        else setLoadingError('문자 발송 현황을 불러오지 못했어요.');
      });
    return () => controller.abort();
  }, [revision, onSessionExpired, waitingForSave]);

  useEffect(() => {
    if (waitingForSave) return;
    function reloadOnReturn() {
      if (!document.hidden) setRevision((current) => current + 1);
    }
    window.addEventListener('focus', reloadOnReturn);
    return () => window.removeEventListener('focus', reloadOnReturn);
  }, [waitingForSave]);

  function refresh() {
    if (waitingForSave) return;
    setItems(null);
    setLoadingError('');
    setRevision((current) => current + 1);
  }

  async function send() {
    if (!action || waitingForSave || !activeTemplate) return;
    const { subject, text } = activeTemplate;
    setSending(true);
    setNotice(null);
    try {
      const result = await trackWrite(async () => {
        try {
          if (action.type === 'batch') return await sendTicketMessages({ subject, text });
          await resendTicketMessage(action.recipient.id, { subject, text });
        } finally {
          onSmsProcessed();
        }
      });
      setNotice(result ? {
        text: result.total === 0 ? '현재 발송 대상이 없어요.' : `발송 완료 ${result.sent}건 · 실패 ${result.failed}건`,
        error: result.failed > 0,
      } : { text: '문자를 다시 보냈어요.', error: false });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onSessionExpired();
        return;
      }
      setNotice({ text: err instanceof Error ? err.message : '문자 발송 결과를 확인하지 못했어요.', error: true });
    } finally {
      setAction(null);
      setSending(false);
      refresh();
    }
  }

  const counts = items && {
    미발송: items.filter((item) => item.smsStatus === '미발송').length,
    발송완료: items.filter((item) => item.smsStatus === '발송완료').length,
    실패: items.filter((item) => item.smsStatus === '실패').length,
  };
  const keyword = search.trim().toLocaleLowerCase();
  const rows = items?.filter((item) => item.smsStatus === status && item.name.toLocaleLowerCase().includes(keyword)) ?? [];
  const failurePages = Math.ceil(rows.length / FAILURE_PAGE_SIZE);
  const currentFailurePage = Math.min(failurePage, Math.max(0, failurePages - 1));
  const batch = action?.type === 'batch';
  const unsent = counts?.미발송 ?? 0;
  const sample = action?.type === 'resend' ? action.recipient
    : items?.find((item) => item.smsStatus === '미발송');
  const sampleText = activeTemplate?.text.replace(/\{(이름|인원|티켓링크)\}/g, (token) => {
    if (token === '{이름}') return sample?.name ?? '예매자';
    if (token === '{인원}') return String(sample?.ticketCount ?? 1);
    return defaultTemplate?.ticketLinkPreview ?? '[개별 티켓 링크]';
  });

  return (
    <AdminShell>
      <div className="flex min-h-[calc(100dvh-56px)] flex-col">
      <AdminHeader title="문자 관리" detail="입금 확인된 예매에 확인 문자 발송 · CoolSMS" onBack={onBack} onRefresh={refresh} />
      <label className="admin-field mb-2.5 flex min-h-11 items-center gap-2.5 !py-0 text-[#5b5960]">
        <AdminIcon name="search" size={17} />
        <input type="search" className="min-w-0 flex-1 py-2.5 text-[#17161a]" aria-label="이름으로 검색"
          placeholder="이름으로 검색 (예: 김들불)" value={search}
          onChange={(event) => { setSearch(event.target.value); setFailurePage(0); }} />
      </label>
      <div className="mb-3 grid grid-cols-3 gap-2" aria-label="문자 발송 상태">
        {STATUSES.map((label) => (
          <button key={label} type="button" aria-pressed={status === label} onClick={() => {
            setStatus(label);
            setFailurePage(0);
          }} className={`admin-card min-w-0 cursor-pointer px-3.5 py-3 text-left ${status === label
            ? label === '실패' ? 'ring-2 ring-[#b8361f] ring-inset' : 'ring-2 ring-[#17161a] ring-inset'
            : ''}`}>
            <b className={`block text-2xl font-black tabular-nums ${label === '실패' ? 'text-[#b8361f]' : ''}`}>{counts?.[label] ?? '—'}</b>
            <span className="admin-muted font-bold">{label === '발송완료' ? '발송 완료' : label}</span>
          </button>
        ))}
      </div>
      {notice && <p role={notice.error ? 'alert' : 'status'} className={`mb-3 ${notice.error ? 'admin-error' : 'admin-muted'}`}>{notice.text}</p>}
      {loadingError ? <p role="alert" className="admin-error">{loadingError}</p>
        : !items ? <p role="status" className="admin-muted">문자 발송 현황을 불러오는 중…</p>
        : rows.length === 0 ? <p className="admin-card p-4 text-center text-sm">{keyword ? '검색 결과가 없어요.' : '이 상태의 예매가 없어요.'}</p>
        : status === '실패' ? (
          <>
            <ul className="space-y-2">
              {rows.slice(currentFailurePage * FAILURE_PAGE_SIZE, (currentFailurePage + 1) * FAILURE_PAGE_SIZE).map((recipient) => (
                <SmsFailure key={`${recipient.id}-${revision}`} recipient={recipient} onSessionExpired={onSessionExpired}
                  onHistory={() => setHistory(recipient)} onResend={() => setAction({ type: 'resend', recipient })} />
              ))}
            </ul>
            {failurePages > 1 && <nav aria-label="실패 목록 페이지" className="admin-muted mt-3 flex items-center justify-center gap-3">
              <button type="button" className="admin-icon-button" aria-label="이전 페이지" disabled={!currentFailurePage}
                onClick={() => setFailurePage(currentFailurePage - 1)}><AdminIcon name="back" size={14} /></button>
              <span>{currentFailurePage + 1} / {failurePages}</span>
              <button type="button" className="admin-icon-button" aria-label="다음 페이지" disabled={currentFailurePage + 1 === failurePages}
                onClick={() => setFailurePage(currentFailurePage + 1)}><AdminIcon name="right" size={14} /></button>
            </nav>}
            <p className="admin-muted mx-1 mt-3 leading-relaxed">번호 오류는 예매 관리에서 번호를 고친 뒤 재전송하세요. 충전 잔액·API 키 오류는 CoolSMS 콘솔을 확인하세요.</p>
          </>
        ) : (
          <div className="admin-card">
            <table className="admin-table admin-reservation-table">
              <colgroup><col /><col className="w-[31%]" /><col className="w-[13%]" /><col className="w-[22%]" /></colgroup>
              <thead><tr><th>이름</th><th>전화번호</th><th>인원</th><th className="text-right">{status === '미발송' ? '입금 확인' : '발송 기록'}</th></tr></thead>
              <tbody>
                {rows.map((recipient) => (
                  <tr key={recipient.id}>
                    <td className="wrap-anywhere font-bold">{recipient.name}</td>
                    <td className="whitespace-nowrap">{formatPhone(recipient.phone)}</td>
                    <td>{recipient.ticketCount}</td>
                    <td className="text-right">
                      {status === '미발송' ? <span className="text-[#5b5960]">확인됨</span>
                        : <button type="button" className="admin-icon-button px-2" onClick={() => setHistory(recipient)}>기록</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {status === '미발송' && (
        <div className="sticky bottom-0 mt-auto grid grid-cols-[minmax(88px,0.46fr)_minmax(0,1fr)] gap-2 bg-[#f4f2ed] pb-2 pt-4">
          <button type="button" className="admin-button" onClick={() => setEditingTemplate(true)}>내용 수정</button>
          <button type="button" disabled={!unsent || !!loadingError} className="admin-button admin-button-danger w-full"
            onClick={() => setAction({ type: 'batch' })}>{unsent}명에게 문자 보내기</button>
        </div>
      )}
      {action && (
        <AdminSheet title={batch ? `${unsent}명에게 문자를 보낼까요?` : '티켓 문자를 다시 보낼까요?'}
          pending={sending} onClose={() => setAction(null)} centered>
          <p className="admin-muted">
            {batch
              ? keyword ? '검색어와 관계없이 입금이 확인된 모든 미발송 예매에 보내요.' : '입금 확인된 미발송 예매에만 보내요.'
              : `${action.recipient.name}님 · ${formatPhone(action.recipient.phone)}`}
          </p>
          {activeTemplate ? <>
            <div className="mt-3 max-h-[40dvh] overflow-y-auto rounded-[14px] bg-[#f4f2ed] p-3.5 text-[13px] leading-relaxed">
              <p className="mb-1 font-bold">{activeTemplate.subject}</p>
              <p className="whitespace-pre-wrap wrap-anywhere">{sampleText}</p>
            </div>
            <p className="admin-muted mt-2">LMS · 수신자별 티켓 링크가 들어가요.</p>
          </> : <p className={`mt-3 ${templateError ? 'admin-error' : 'admin-muted'}`}
            role={templateError ? 'alert' : 'status'}>{templateError || '문자 미리보기를 불러오는 중…'}</p>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" disabled={sending} className="admin-button" onClick={() => setAction(null)}>취소</button>
            <button type="button" disabled={!activeTemplate || sending || (batch && (!unsent || !!loadingError))}
              className="admin-button admin-button-danger min-h-12 !border-[#b83f0d] !bg-[#b83f0d]"
              onClick={() => void send()}>{sending ? '발송 중…' : '보내기'}</button>
          </div>
        </AdminSheet>
      )}
      {editingTemplate && <SmsTemplateEditor initialTemplate={activeTemplate} defaultTemplate={defaultTemplate}
        loadError={templateError} onClose={() => setEditingTemplate(false)}
        onSave={(draft) => {
          const isDefault = draft.subject === defaultTemplate?.subject && draft.text === defaultTemplate.text;
          setTemplate(isDefault ? undefined : draft);
          try {
            if (isDefault) sessionStorage.removeItem(TEMPLATE_KEY);
            else sessionStorage.setItem(TEMPLATE_KEY, JSON.stringify(draft));
          } catch {
            // The in-memory template remains available until this page is left.
          }
          setEditingTemplate(false);
          setNotice({ text: '문자 내용을 저장했어요.', error: false });
        }} />}
      {history && <SmsHistory recipient={history} onClose={() => setHistory(null)} onSessionExpired={onSessionExpired} />}
      </div>
    </AdminShell>
  );
}

function SmsTemplateEditor({ initialTemplate, defaultTemplate, loadError, onClose, onSave }: {
  initialTemplate: SmsTemplate | undefined;
  defaultTemplate: SmsTemplate | undefined;
  loadError: string;
  onClose: () => void;
  onSave: (template: SmsTemplate) => void;
}) {
  const [edited, setDraft] = useState<SmsTemplate>();
  const draft = edited ?? initialTemplate;
  const [error, setError] = useState('');
  const textarea = useRef<HTMLTextAreaElement>(null);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    if (!draft.subject.trim() || !draft.text.includes('{티켓링크}')) {
      setError('제목을 입력하고 내용에 {티켓링크}를 넣어 주세요.');
      return;
    }
    onSave({ subject: draft.subject.trim(), text: draft.text.trim() });
  }

  function insert(field: typeof TEMPLATE_FIELDS[number]) {
    if (!draft || !textarea.current) return;
    const { selectionStart, selectionEnd } = textarea.current;
    const token = `{${field}}`;
    const text = draft.text.slice(0, selectionStart) + token + draft.text.slice(selectionEnd);
    if (text.length > 500) return;
    setDraft({ ...draft, text });
    requestAnimationFrame(() => {
      textarea.current?.focus();
      textarea.current?.setSelectionRange(selectionStart + token.length, selectionStart + token.length);
    });
  }

  return (
    <AdminSheet title="문자 내용 수정" onClose={onClose} showClose className="admin-sms-template-sheet">
      {draft ? (
        <form onSubmit={save} className="flex flex-1 flex-col gap-3">
          <label className="block text-[13px] font-bold">제목
            <input className="admin-field mt-1 font-normal" required maxLength={40} value={draft.subject}
              onChange={(event) => setDraft({ ...draft, subject: event.target.value })} />
          </label>
          <label className="block text-[13px] font-bold">내용
            <textarea ref={textarea} className="admin-field mt-1 block h-[230px] resize-none font-normal leading-relaxed" required maxLength={500}
              value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_FIELDS.map((field) => <button key={field} type="button" onClick={() => insert(field)}
                className="rounded-full bg-[#eeece6] px-2 py-1 text-[12px] font-bold">+ {field}</button>)}
            </div>
            <span className="admin-muted">{draft.text.length}자 · LMS</span>
          </div>
          <button type="button" disabled={!defaultTemplate} className="self-start text-xs font-bold text-[#5b5960] underline disabled:opacity-50"
            onClick={() => {
              setDraft(defaultTemplate);
              setError('');
            }}>기본 문구로 되돌리기</button>
          {(error || loadError) && <p role="alert" className="admin-error">{error || loadError}</p>}
          <div className="sticky bottom-0 mt-auto grid grid-cols-2 gap-2 bg-white pt-4">
            <button type="button" className="admin-button min-h-12" onClick={onClose}>취소</button>
            <button className="admin-button admin-button-primary min-h-12">저장</button>
          </div>
        </form>
      ) : loadError ? <p role="alert" className="admin-error">{loadError}</p>
        : <p role="status" className="admin-muted">기본 문자 내용을 불러오는 중…</p>}
    </AdminSheet>
  );
}

function SmsFailure({ recipient, onSessionExpired, onHistory, onResend }: {
  recipient: AdminReservation;
  onSessionExpired: () => void;
  onHistory: () => void;
  onResend: () => void;
}) {
  const [log, setLog] = useState<TicketMessageLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    getTicketMessageLogs(recipient.id, controller.signal)
      .then((logs) => {
        if (!controller.signal.aborted) setLog(logs.find((entry) => entry.status === '실패') ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onSessionExpired();
        else setError(true);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [recipient.id, onSessionExpired]);

  return (
    <li className="admin-card grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 px-4 py-3.5">
      <p className="min-w-0 wrap-anywhere text-[14px]">
        <b>{recipient.name}</b> <span className="admin-muted whitespace-nowrap">{formatPhone(recipient.phone)}</span>
      </p>
      <button type="button" className="admin-button admin-button-primary row-span-2 !min-h-[34px] !rounded-[10px] !px-3 !text-xs"
        onClick={onResend}>재전송</button>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <button type="button" className="max-w-full cursor-pointer rounded-full bg-[#fbe6e2] px-2 py-0.5 text-left text-[11px] font-bold text-[#b8361f]"
          aria-label={`${recipient.name}님 문자 기록`} onClick={onHistory}>
          {loading ? '실패 사유 조회 중…' : error ? '기록 조회 실패' : log?.failReason || '발송 실패'}
        </button>
        {log && <time dateTime={log.sentAt} className="admin-muted whitespace-nowrap">{formatSmsTime(log.sentAt)}</time>}
      </div>
    </li>
  );
}

function SmsHistory({ recipient, onClose, onSessionExpired }: {
  recipient: AdminReservation;
  onClose: () => void;
  onSessionExpired: () => void;
}) {
  const [logs, setLogs] = useState<TicketMessageLog[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    getTicketMessageLogs(recipient.id, controller.signal)
      .then((logs) => { if (!controller.signal.aborted) setLogs(logs); })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onSessionExpired();
        else setError(true);
      });
    return () => controller.abort();
  }, [recipient.id, onSessionExpired]);

  return (
    <AdminSheet title={`${recipient.name}님 문자 기록`} onClose={onClose}>
      {error ? <p role="alert" className="admin-error">문자 기록을 불러오지 못했어요.</p>
        : !logs ? <p role="status" className="admin-muted">문자 기록을 불러오는 중…</p>
        : logs.length === 0 ? <p className="admin-muted">발송 기록이 없어요.</p>
        : (
          <ul className="admin-card divide-y divide-[#f1eee8]">
            {logs.map((log, index) => (
              <li key={`${log.sentAt}-${index}`} className="px-3 py-2 text-sm">
                <b>{log.status}</b> <time dateTime={log.sentAt} className="admin-muted">{formatSmsTime(log.sentAt)}</time>
                {log.failReason && <p className="admin-error mt-1">{log.failReason}</p>}
              </li>
            ))}
          </ul>
        )}
      <button type="button" className="admin-button mt-4 w-full" onClick={onClose}>닫기</button>
    </AdminSheet>
  );
}
