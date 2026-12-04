import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError, enterStaffTicket, getStaffTicket, type StaffTicketResponse } from '../api/concert';

const REASON_TEXT: Record<string, string> = {
  NOT_FOUND: '없는 티켓이에요',
  NOT_PAID: '입금 확인 전이에요 — 안내 데스크로 안내해 주세요',
  ALL_ENTERED: '이미 모두 입장했어요',
};

// 스태프가 QR(/staff/tickets/:토큰)을 찍으면 열리는 입장 처리 화면.
// API가 401이면 로그인 전이라는 뜻 → 로그인 화면으로 보냈다가, 로그인 후 이 주소로 되돌아옴
export default function StaffTicket() {
  const { ticketToken = '' } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [data, setData] = useState<StaffTicketResponse | null>(null);
  const [error, setError] = useState('');
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);

  const goLogin = () => navigate(`/staff/login?next=${encodeURIComponent(pathname)}`, { replace: true });

  useEffect(() => {
    let cancelled = false;
    getStaffTicket(ticketToken)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setCount(1);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          navigate(`/staff/login?next=${encodeURIComponent(pathname)}`, { replace: true });
        } else if (e instanceof ApiError && e.status === 403) {
          setError('스태프 권한이 없어요.');
        } else {
          setError('불러오지 못했어요. 네트워크를 확인하고 다시 열어주세요.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [ticketToken, pathname, navigate]);

  const enter = async () => {
    if (busy || !data) return;
    setBusy(true); // 연타 방지
    try {
      const r = await enterStaffTicket(ticketToken, count);
      setData({ ...data, enteredCount: r.enteredCount, remaining: r.remaining, canEnter: r.remaining > 0, reason: r.remaining > 0 ? undefined : 'ALL_ENTERED' });
      setCount(1);
      setError('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) goLogin();
      else setError(e instanceof ApiError ? e.message : '입장 처리에 실패했어요.');
    } finally {
      setBusy(false);
    }
  };

  const remaining = data?.remaining ?? 0;

  return (
    <div className="mx-auto min-h-screen w-full max-w-[430px] bg-[#060608] px-6 pb-12 pt-12 text-white">
      {!data && !error && <p className="mt-24 text-center text-white/64">불러오는 중…</p>}
      {error && <p className="mt-6 rounded-xl bg-[#e2564a]/15 p-3 text-center text-[13px] font-bold text-[#ff9a8f]">{error}</p>}
      {data && (
        <div className="mt-4 rounded-[22px] bg-[#f2efe8] p-6 text-[#0b0a0e]">
          <p
            className={`text-center text-lg font-black ${data.canEnter ? 'text-[#1f8a4c]' : 'text-[#b8361f]'}`}
          >
            {data.canEnter ? '입장 가능' : REASON_TEXT[data.reason ?? ''] ?? '입장할 수 없어요'}
          </p>
          {data.name && (
            <div className="mt-4 text-center">
              <b className="text-2xl">{data.name}님</b>
              <p className="mt-1 text-[13px] text-[#0b0a0e]/70">
                {data.ticketCount}매 · 입장 {data.enteredCount ?? 0} · 남은 {data.remaining ?? 0}
              </p>
              <p className="mt-1 text-[12.5px] text-[#0b0a0e]/60">
                {data.payMethod} · {data.totalPrice?.toLocaleString()}원 · {data.status}
              </p>
            </div>
          )}
          {data.entries && data.entries.length > 0 && (
            <ul className="mt-3 text-center text-[12px] text-[#0b0a0e]/60">
              {data.entries.map((en, i) => (
                <li key={i}>
                  {en.count}명 · {en.enteredAt.replace('T', ' ').slice(0, 16)}
                </li>
              ))}
            </ul>
          )}
          {data.canEnter && remaining > 0 && (
            <div className="mt-6 flex flex-col items-center gap-4">
              <div className="flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => setCount((c) => Math.max(1, c - 1))}
                  className="h-11 w-11 rounded-full bg-[#0b0a0e]/10 text-2xl font-bold"
                  aria-label="한 명 줄이기"
                >
                  −
                </button>
                <b className="w-10 text-center text-3xl">{count}</b>
                <button
                  type="button"
                  onClick={() => setCount((c) => Math.min(remaining, c + 1))}
                  className="h-11 w-11 rounded-full bg-[#0b0a0e]/10 text-2xl font-bold"
                  aria-label="한 명 늘리기"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                onClick={enter}
                disabled={busy}
                className="h-12 w-full rounded-xl bg-[#0b0a0e] text-[15px] font-extrabold text-white disabled:opacity-50"
              >
                {busy ? '처리 중…' : `${count}명 입장 처리`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
