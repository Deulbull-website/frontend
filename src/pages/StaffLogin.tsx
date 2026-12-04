import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, staffLogin } from '../api/concert';

// 로그인 뒤 돌아갈 주소는 /staff/ 로 시작하는 내부 경로만 허용 (엉뚱한 외부 주소로 보내지 않게)
function safeNext(next: string | null) {
  return next && /^\/staff\/[^/]/.test(next) && !next.startsWith('//') ? next : '/staff/login';
}

// 스태프 로그인 — 한 번 로그인하면 쿠키가 60일 유지돼서 이후엔 QR을 찍으면 바로 열림
export default function StaffLogin() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError('');
    try {
      await staffLogin(password);
      const next = safeNext(params.get('next'));
      navigate(next === '/staff/login' ? '/' : next, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? '비밀번호가 맞지 않아요.'
          : err instanceof ApiError && err.message
            ? err.message // 서버가 알려준 이유를 그대로 보여줌 (예: 시도 횟수 초과)
            : '로그인에 실패했어요. 네트워크를 확인해 주세요.',
      );
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[430px] flex-col justify-center bg-[#060608] px-7 text-white">
      <h1 className="text-xl font-black">스태프 로그인</h1>
      <p className="mt-2 text-[13px] leading-[1.7] text-white/64">
        처음 한 번만 로그인하면 이 기기에서는 계속 바로 열려요.
        <br />
        관객이라면 로그인할 필요 없어요.
      </p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="스태프 비밀번호"
          autoComplete="current-password"
          className="h-12 rounded-xl border border-white/15 bg-white/6 px-4 text-[15px] outline-none focus:border-white/40"
        />
        {error && <p className="text-[13px] font-bold text-[#ff9a8f]">{error}</p>}
        <button
          type="submit"
          disabled={busy || !password}
          className="h-12 rounded-xl bg-[#f2efe8] text-[15px] font-extrabold text-[#0b0a0e] disabled:opacity-50"
        >
          {busy ? '로그인 중…' : '로그인'}
        </button>
      </form>
    </div>
  );
}
