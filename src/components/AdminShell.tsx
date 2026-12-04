import { useEffect, useRef, useState, type ReactNode } from 'react';

const ICONS = {
  fire: 'M12 1.5c.9 3.6 5.6 5.6 5.6 11.4A5.6 5.6 0 0 1 6.4 12.9c0-2.3 1.1-4 2.3-5.1.1 2.2 1.3 3.4 2.4 3.6-.6-3.9 2-6.3.9-9.9Z',
  ticket: 'M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4Z',
  message: 'M4 5h16v11H9l-5 4Z',
  next: 'm6 5 9 7-9 7z M18 5v14',
  right: 'm9 5 7 7-7 7',
  back: 'm14 5-7 7 7 7',
  search: 'M15 15l5 5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  edit: 'm14 5 5 5 M4 20l5-1L21 7l-5-5L4 14Z',
  trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  refresh: 'M21 10a9 9 0 1 0-2 8 M21 4v6h-6',
  camera: 'M3 7h5l2-3h4l2 3h5v13H3Z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  link: 'm10 13 4-4 M9 15l-2 2a3 3 0 1 1-4-4l5-5a3 3 0 0 1 4 0m3 1 2-2a3 3 0 1 1 4 4l-5 5a3 3 0 0 1-4 0',
  check: 'm4 12 5 5L20 6',
};

export function AdminIcon({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) {
  const filled = name === 'fire' || name === 'next';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
      stroke={name === 'fire' ? 'none' : 'currentColor'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function AdminShell({ dark = false, children, pageClassName = '' }: { dark?: boolean; children: ReactNode; pageClassName?: string }) {
  return (
    <div className={`admin-stage ${dark ? '!bg-[#0b0a0e] !text-white' : ''}`}>
      <main className={`admin-page ${dark ? '!bg-[#0b0a0e]' : ''} ${pageClassName}`}>{children}</main>
    </div>
  );
}

export function AdminHeader({ title, detail, onBack, onRefresh, beforeRefresh }: {
  title: string;
  detail?: string;
  onBack: () => void;
  onRefresh?: () => void;
  beforeRefresh?: ReactNode;
}) {
  return (
    <header className="mb-4 flex items-start gap-2 px-1">
      <button type="button" className="grid h-8 w-7 shrink-0 place-items-center" aria-label="뒤로" onClick={onBack}><AdminIcon name="back" /></button>
      <div className="flex-1">
        <h1 className="text-[21px] font-black">{title}</h1>
        {detail && <p className="admin-muted mt-0.5">{detail}</p>}
      </div>
      {beforeRefresh}
      {onRefresh && <button type="button" className="admin-icon-button w-8 shrink-0" aria-label="새로고침" onClick={onRefresh}><AdminIcon name="refresh" size={16} /></button>}
    </header>
  );
}

export function AdminSheet({ title, eyebrow, children, onClose, pending = false, showClose = false, centered = false, centerIcon, className = '', closeOnCancel = true }: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  onClose: () => void;
  pending?: boolean;
  showClose?: boolean;
  centered?: boolean;
  centerIcon?: 'trash';
  className?: string;
  closeOnCancel?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
      <dialog ref={ref} className={`admin-dialog ${centered ? 'admin-dialog-centered' : ''} ${className}`} aria-label={title} onCancel={(event) => {
      event.preventDefault();
      if (closeOnCancel && !pending) onClose();
    }}>
        {centerIcon ? (
          <div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-[#fae5e0] text-[#b8361f]">
            <AdminIcon name={centerIcon} size={19} />
          </div>
        ) : !centered && <div className="mx-auto mb-3 h-1 w-8 rounded bg-[#ded9d0]" aria-hidden="true" />}
          {eyebrow && <p className="admin-muted mb-2">{eyebrow}</p>}
          <div className={`flex items-center justify-between gap-3 ${centered ? 'mb-1.5' : 'mb-3'}`}>
            <h2 className={`font-black ${centered ? 'text-lg leading-snug break-keep' : 'text-xl'}`}>{title}</h2>
          {showClose && <button type="button" aria-label="닫기" disabled={pending} onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#eeece6] text-lg disabled:opacity-50">×</button>}
        </div>
      {children}
    </dialog>
  );
}

export function AdminLogin({ staff = false, error, pending, onLogin }: {
  staff?: boolean;
  error: string;
  pending: boolean;
  onLogin: (password: string) => Promise<boolean>;
}) {
  const [missingPassword, setMissingPassword] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const password = String(new FormData(form).get('password') ?? '');
    if (staff && !password.trim()) {
      setMissingPassword(true);
      form.querySelector('input')?.focus();
      return;
    }
    setMissingPassword(false);
    void onLogin(password).then((success) => { if (success) form.reset(); });
  }

  if (staff) {
    const staffError = missingPassword ? '비밀번호를 입력해 주세요.' : error;
    return (
      <AdminShell pageClassName="max-w-[390px] bg-[#f4f2ed] px-5 pt-[max(44px,env(safe-area-inset-top))]">
        <header className="px-1">
          <span className="inline-flex h-[22px] items-center rounded-full bg-[#17161a] px-2 text-[10px] font-black leading-none text-white">STAFF</span>
          <h1 className="mt-3 text-2xl leading-8 font-black">입장 확인</h1>
          <p className="admin-muted mt-0.5 leading-5">26-2 들불 정기공연 설야</p>
        </header>
        <form noValidate onSubmit={submit} className="admin-card mt-9 rounded-[20px] px-5 py-6">
          <h2 className="text-lg leading-[26px] font-black">스태프 로그인</h2>
          <p className="admin-muted mt-0.5 mb-4 leading-5">관객 QR을 처음 찍으면 한 번만 로그인해요.</p>
          <label className="block text-[13px] leading-5 font-bold" htmlFor="staff-password">비밀번호</label>
          <input id="staff-password" type="password" name="password" autoComplete="current-password" required readOnly={pending}
            onChange={() => setMissingPassword(false)} aria-invalid={Boolean(staffError)} aria-describedby={staffError ? 'staff-login-error' : undefined}
            className={`admin-field mt-1 h-[46px] px-3.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 ${staffError ? '!border-[#c2341f] ring-2 ring-[#c2341f]/15 focus-visible:outline-[#c2341f]/25' : 'focus-visible:outline-[#17161a]/60'}`} />
          {staffError && <p id="staff-login-error" role="alert" className="mt-1.5 text-xs leading-5 font-bold text-[#b8361f]">{staffError}</p>}
          <button disabled={pending} className="admin-button admin-button-primary mt-3.5 h-[50px] w-full rounded-[14px] text-[15px]">
            {pending ? '접속 중…' : '로그인'}
          </button>
        </form>
        <p className="admin-muted mt-[18px] px-2 leading-5">이 화면은 공연 스태프 전용이에요. 관객이시라면 문자로 받은 QR을 스태프에게 보여주세요.</p>
      </AdminShell>
    );
  }

  return (
    <AdminShell dark>
      <div className="pt-[min(27vh,150px)] text-center">
        <div className="mb-2 flex justify-center text-[#e2564a]"><AdminIcon name="fire" size={44} /></div>
        <h1 className="font-['Bebas_Neue',sans-serif] text-4xl tracking-[.12em]">DEULBULL ADMIN</h1>
        <p className="mt-1 text-[13px] text-white/65">들불 2026-2 정기공연 관리자 페이지</p>
      </div>
      <form onSubmit={submit} className="mt-10 px-3">
        <label className="block text-[13px] font-bold" htmlFor="management-password">비밀번호</label>
        <input id="management-password" type="password" name="password" autoComplete="current-password" required
          className="admin-field mt-1 !border-white/15 !bg-[#1b1a21] !text-white" placeholder="관리자 비밀번호" />
        {error && <p role="alert" className="mt-2 text-[13px] text-[#ff9a8f]">{error}</p>}
        <button disabled={pending} className="admin-button mt-3 w-full !border-[#f2efe8] !bg-[#f2efe8]">
          {pending ? '접속 중…' : '접속'}
        </button>
        <p className="mt-5 text-[12px] leading-6 text-white/60">
          이 주소는 외부에 공유하지 말아주세요.
        </p>
      </form>
    </AdminShell>
  );
}
