import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import FallbackImage from '../components/FallbackImage';
import { KakaoIcon } from './Ticket';
import {
  ApiError,
  createReservation,
  getSongs,
  type PayMethod,
} from '../api/concert';
import { CONCERT, PAYMENT, formatPhone, won } from '../lib/concert';

const SERVER_DOWN_MESSAGE = [
  '일시적으로 서버에 연결되지 않아 예매가 아직 저장되지 않았어요.',
  "송금하셨다면 이 화면을 닫지 말고 잠시 후 '최종 제출'을 다시 눌러 주세요.",
  '계속 안 되면 카카오톡 오픈채팅으로 이름·연락처·입금 시각을 알려 주세요.',
].join('\n');

const POSTER_SRC = '/images/poster/poster-front.jpg';
const PAY_METHODS: { value: PayMethod; label: string }[] = [
  { value: '카카오페이', label: '카카오페이로 송금' },
  { value: '네이버페이', label: '네이버페이로 송금' },
  { value: '계좌이체', label: '직접 계좌 이체' },
];

type Errors = Partial<Record<'name' | 'phone' | 'payMethod' | 'agree', string>>;

// 예매 2단계: STEP 1 예매자 정보 입력 → STEP 2 송금 → 최종 제출(이때 처음으로 서버에 예매가 기록됨) → 완료 팝업
export default function TicketBook() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);

  // STEP 1 입력값
  const [name, setName] = useState('');
  const [phone, setPhone] = useState(['', '', '']);
  const [qty, setQty] = useState(1);
  const [payMethod, setPayMethod] = useState<PayMethod | null>(null);
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  // 최종 제출 상태: 서버에 예매를 만드는 요청은 STEP 2의 "최종 제출"에서만 한 번 보냄
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  // 1단계 "송금하기"를 누를 때 서버가 살아 있는지 확인 (다운된 줄 모르고 송금부터 하는 일을 막음)
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const sentRef = useRef(false); // 요청이 나간 뒤에는(성공 포함) 연타·재제출로 중복 기록이 생기지 않게 막음

  const nameRef = useRef<HTMLInputElement | null>(null);
  const phoneRefs = [useRef<HTMLInputElement | null>(null), useRef<HTMLInputElement | null>(null), useRef<HTMLInputElement | null>(null)];
  const payRef = useRef<HTMLFieldSetElement | null>(null);
  const agreeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const phoneDigits = phone.join('');
  const total = CONCERT.price * qty;
  const onSiteTotal = CONCERT.onSitePrice * qty;

  const setPhonePart = (i: number, raw: string) => {
    const max = i === 0 ? 3 : 4;
    const v = raw.replace(/\D/g, '').slice(0, max);
    setPhone((p) => p.map((x, idx) => (idx === i ? v : x)));
    // 칸이 다 차면 다음 칸으로 자동 이동
    if (v.length === max && i < 2) phoneRefs[i + 1].current?.focus();
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (!name.trim()) e.name = '* 예매자 성함을 입력해주세요.';
    if (!phoneDigits) e.phone = '* 전화번호를 입력해 주세요.';
    else if (!/^01[016789]\d{7,8}$/.test(phoneDigits)) e.phone = '* 전화번호를 정확히 입력해 주세요.';
    if (!payMethod) e.payMethod = '* 결제 수단을 선택해 주세요.';
    if (!agree) e.agree = '* 개인정보 수집·이용에 동의해주세요.';
    return e;
  };

  // STEP 1 "송금하기": 입력을 확인하고, 서버가 응답하는지(셋리스트 조회) 본 뒤 2단계로 넘어감.
  // 예매는 만들지 않으므로 뒤로 갔다 와도 기록이 쌓이지 않음
  const handleSubmit = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) {
      // 빈 칸이 있으면 첫 번째 문제 칸으로 이동
      if (e.name) nameRef.current?.focus();
      else if (e.phone) phoneRefs[phone.findIndex((p) => !p) === -1 ? 0 : phone.findIndex((p) => !p)].current?.focus();
      else if (e.payMethod) payRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else agreeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (checking) return;
    setCheckError(null);
    setChecking(true);
    try {
      await getSongs(); // DB까지 거쳐 응답하는 API — 되면 예매 저장도 된다고 봄
      setServerError(null);
      setStep(2);
    } catch {
      setCheckError('지금은 예매 서버에 연결할 수 없어요. 송금하지 말고 잠시 후 다시 시도해 주세요.');
    } finally {
      setChecking(false);
    }
  };

  // STEP 2 "최종 제출": 여기서 처음 서버에 예매를 만듦 (한 번만)
  const finalSubmit = async () => {
    if (sentRef.current || submitting || done) return;
    const e = validate();
    if (Object.keys(e).length > 0) {
      setStep(1);
      setErrors(e);
      return;
    }
    sentRef.current = true;
    setServerError(null);
    setSubmitting(true);
    try {
      await createReservation({ name: name.trim(), phone: phoneDigits, ticketCount: qty, payMethod: payMethod as PayMethod });
      setDone(true);
    } catch (err) {
      sentRef.current = false; // 실패했으면 다시 제출할 수 있게 풀어줌
      if (err instanceof ApiError) {
        if (err.status === 409) setServerError('지금은 온라인 예매 기간이 아니에요. (12.04 오픈 ~ 12.18 마감)');
        else if (err.status === 429) setServerError('요청이 너무 많아요. 잠시 후 다시 시도해 주세요.');
        else if (err.status === 400) setServerError('입력하신 정보를 다시 확인해 주세요.');
        else setServerError(err.message);
      } else {
        setServerError('예매 중 문제가 발생했어요. 잠시 후 다시 시도해 주세요.');
      }
      // 송금은 이미 했을 수 있으니, 서버 연결 문제(끊김·5xx)일 때는 닫지 말고 다시 누르라고 안내
      if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) {
        setServerError(SERVER_DOWN_MESSAGE);
      }
    } finally {
      setSubmitting(false);
    }
  };

  /* ───────── STEP 2 : 송금 ───────── */
  if (step === 2) {
    return (
      <Step2
        name={name.trim()}
        phone={phoneDigits}
        qty={qty}
        payMethod={payMethod as PayMethod}
        total={total}
        onBack={() => setStep(1)}
        done={done}
        submitting={submitting}
        error={serverError}
        onSubmit={() => void finalSubmit()}
        onClose={() => navigate('/')}
      />
    );
  }

  /* ───────── STEP 1 : 예매자 정보 ───────── */
  return (
    <div className="mx-auto min-h-screen w-full max-w-[430px] bg-[#0b0a0e] text-white">
      {/* 상단: 포스터를 흐리게 깐 헤더 */}
      <div className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute -inset-[30px] blur-[26px] brightness-50">
          <FallbackImage src={POSTER_SRC} alt="" placeholder="" className="h-full w-full border-0 bg-[#1a1820]" />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,10,14,.2),#0b0a0e)]" />
        <BookHeader onBack={() => navigate('/ticket')} />
        <div className="relative px-6 pt-4">
          <Progress step={1} />
          <span className="mt-2.5 block text-[13px] text-white/70">STEP 1 · 예매자 정보</span>
        </div>
        {/* 왼쪽: 설야 · 날짜를 쌓고, 오른쪽 가격 줄과 맨 아래를 맞춤 */}
        <div className="relative flex items-end justify-between gap-4 px-6 pb-3.5 pt-3.5">
          <div className="flex min-w-0 flex-col gap-2.5">
            <h1 className="m-0 text-4xl font-black leading-[1.1] tracking-[0.06em]">
              {CONCERT.title}
              <span className="ml-2 text-[0.5em] font-light tracking-[0.1em] opacity-75">{CONCERT.titleHanja}</span>
            </h1>
            <span className="pb-[2px] text-[13px] leading-none text-white/85">{CONCERT.showStartDateLabel}</span>
          </div>
          <div className="flex flex-none flex-col items-end gap-3">
            <FallbackImage
              src={POSTER_SRC}
              alt="포스터"
              placeholder="포스터"
              className="h-[146px] w-[104px] rounded-lg shadow-[0_10px_30px_rgba(0,0,0,.5)]"
            />
            <span className="flex items-baseline gap-2">
              <s className="text-[13px] text-white/58">현장 {won(CONCERT.onSitePrice)}</s>
              <b className="text-[22px] leading-none">{won(CONCERT.price)}</b>
            </span>
          </div>
        </div>
      </div>

      <div className="mx-6 border-b border-white/10" />

      {/* 예매자 정보 */}
      <div className="px-6 pb-[26px] pt-[22px]">
        <p className="mb-[18px] text-[17px] font-extrabold">예매자 정보</p>

        <label className="mb-2 block text-[13px] font-bold text-white/86" htmlFor="t-name">
          예매자 성함
        </label>
        <input
          id="t-name"
          ref={nameRef}
          value={name}
          onChange={(ev) => setName(ev.target.value)}
          placeholder="김들불"
          autoComplete="name"
          className={inputCls(!!errors.name)}
        />
        {errors.name && <ErrorText>{errors.name}</ErrorText>}

        <label className="mb-2 mt-[18px] block text-[13px] font-bold text-white/86" htmlFor="t-p1">
          예매자 전화번호
        </label>
        <div className="inline-grid grid-cols-[64px_12px_84px_12px_84px] items-center gap-1">
          {[0, 1, 2].map((i) => (
            <Fragment key={i}>
              {i > 0 && (
                <span aria-hidden="true" className="text-center text-white/64">
                  -
                </span>
              )}
              <input
                id={i === 0 ? 't-p1' : undefined}
                ref={phoneRefs[i]}
                value={phone[i]}
                onChange={(ev) => setPhonePart(i, ev.target.value)}
                placeholder={['010', '1234', '5678'][i]}
                inputMode="numeric"
                aria-label={['전화번호 앞자리', '전화번호 가운데', '전화번호 끝자리'][i]}
                className={`${inputCls(!!errors.phone)} px-0 text-center`}
              />
            </Fragment>
          ))}
        </div>
        <p className="mt-1.5 text-xs leading-[1.6] text-white/58">
          입력하신 번호로 예매 확인 문자가 발송돼요. 한 번 더 확인해 주세요!
        </p>
        {errors.phone && <ErrorText className="mt-1">{errors.phone}</ErrorText>}

        <p id="t-qty" className="mb-2 mt-[18px] block text-[13px] font-bold text-white/86">
          예매 수량
        </p>
        <div
          role="group"
          aria-labelledby="t-qty"
          className="inline-grid h-12 grid-cols-[44px_56px_44px] items-center rounded-xl border border-white/14 bg-[#1b1a21]"
        >
          <button
            type="button"
            aria-label="수량 줄이기"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="h-full text-xl text-white disabled:opacity-30"
            disabled={qty <= 1}
          >
            −
          </button>
          <span className="text-center text-[17px] font-extrabold">{qty}</span>
          <button
            type="button"
            aria-label="수량 늘리기"
            onClick={() => setQty((q) => Math.min(99, q + 1))}
            className="h-full text-xl text-white disabled:opacity-30"
            disabled={qty >= 99}
          >
            +
          </button>
        </div>
      </div>

      <Divider />

      {/* 결제 수단 */}
      <fieldset ref={payRef} className="m-0 border-0 px-6 pb-[26px] pt-6">
        <legend className="float-left mb-3.5 w-full p-0 text-[17px] font-extrabold">결제 수단</legend>
        <div className="clear-both flex flex-col gap-2">
          {PAY_METHODS.map((m) => (
            <label
              key={m.value}
              className={`flex h-14 cursor-pointer items-center gap-3 rounded-[14px] border bg-[#16151b] px-4 text-[14.5px] font-bold ${
                payMethod === m.value ? 'border-[#e2564a]' : 'border-white/14'
              }`}
            >
              <input
                type="radio"
                name="pay"
                checked={payMethod === m.value}
                onChange={() => setPayMethod(m.value)}
                className="m-0 h-[18px] w-[18px] accent-[#e2564a]"
              />
              <PayBadge method={m.value} />
              {m.label}
            </label>
          ))}
        </div>
        {errors.payMethod && <ErrorText>{errors.payMethod}</ErrorText>}
      </fieldset>

      <Divider />

      {/* 결제 금액 */}
      <div className="px-6 pb-[26px] pt-6">
        <p className="mb-3.5 text-[17px] font-extrabold">결제 금액</p>
        <div className="flex flex-col gap-2.5 rounded-[18px] border border-white/8 bg-[#16151b] p-4">
          <div className="flex justify-between text-sm">
            <span className="text-white/64">얼리버드 티켓 × {qty}</span>
            <span>{won(total)}</span>
          </div>
          <div className="flex justify-between text-[13px]">
            <span className="text-white/64">현장 예매 시</span>
            <s className="text-[#ff8a7d]">{won(onSiteTotal)}</s>
          </div>
          <div className="h-px bg-white/10" />
          <div className="flex items-baseline justify-between">
            <b className="text-[15px]">총 결제 금액</b>
            <b className="text-[22px]">{won(total)}</b>
          </div>
        </div>
      </div>

      <Divider />

      {/* 개인정보 동의 */}
      <div className="px-6 pt-6">
        <p className="mb-3 text-[17px] font-extrabold">개인정보 수집·이용 동의</p>
        <div className="rounded-[18px] border border-white/8 bg-[#16151b] p-4 text-[12.5px] leading-[1.7] text-white/78">
          <dl className="m-0 grid grid-cols-[64px_minmax(0,1fr)] gap-y-1.5">
            <dt className="text-white/64">수집 항목</dt>
            <dd className="m-0">이름, 전화번호</dd>
            <dt className="text-white/64">수집 목적</dt>
            <dd className="m-0">예매자 확인, 공연 관련 안내</dd>
            <dt className="text-white/64">보유 기간</dt>
            <dd className="m-0">공연 종료 후 7일 이내 파기</dd>
            <dt className="text-white/64">수집 주체</dt>
            <dd className="m-0">한성대학교 중앙노래패 들불</dd>
          </dl>
        </div>
        <label className="mt-3.5 flex cursor-pointer items-center gap-2.5 text-sm font-bold">
          <input
            ref={agreeRef}
            type="checkbox"
            checked={agree}
            onChange={(ev) => setAgree(ev.target.checked)}
            className="m-0 h-5 w-5 accent-[#e2564a]"
          />
          동의합니다 (필수)
        </label>
        {errors.agree && <ErrorText>{errors.agree}</ErrorText>}
      </div>

      <div className="px-6 pb-[34px] pt-6">
        <div className="mb-4 rounded-[14px] border border-[#e2564a]/30 bg-[#e2564a]/10 px-4 py-3.5 text-[12.5px] leading-[1.7] text-white/88">
          정보를 정확히 입력했는지 확인해주세요. 다음 화면에서 송금을 완료하면 됩니다.
        </div>
        {checkError && (
          <p role="alert" className="mb-3 text-center text-[13px] leading-[1.6] text-[#ff8a7d]">
            {checkError}
          </p>
        )}
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={checking}
          className="flex h-[58px] w-full items-center justify-center gap-2 rounded-[29px] bg-[#f2efe8] text-base font-extrabold text-[#0b0a0e] disabled:opacity-60"
        >
          <s className="text-[13px] font-medium text-[#0b0a0e]/55">{won(onSiteTotal)}</s>
          {checking ? '확인 중…' : `${won(total)} 송금하기`}
        </button>
      </div>
    </div>
  );

}

/* ───────── STEP 2 화면 ───────── */
function Step2({
  name,
  phone,
  qty,
  payMethod,
  total,
  onBack,
  done,
  submitting,
  error,
  onSubmit,
  onClose,
}: {
  name: string;
  phone: string;
  qty: number;
  payMethod: PayMethod;
  total: number;
  onBack: () => void;
  done: boolean;
  submitting: boolean;
  error: string | null;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const [toast, setToast] = useState(false);
  // 송금하러 나갔다가(송금 앱·은행 앱) 이 화면으로 돌아오면 "최종 제출 하셨나요?"를 물어봄 — 입금만 하고 제출을 깜빡하는 일 방지
  const leftRef = useRef(false);
  const [askSubmit, setAskSubmit] = useState(false);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && leftRef.current && !done) setAskSubmit(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [done]);

  // 제출 전에 탭을 닫거나 새로고침하려 하면 브라우저가 한 번 더 확인
  useEffect(() => {
    if (done) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [done]);

  // 입금처는 서버 응답이 아니라 lib/concert.ts의 PAYMENT 값을 사용
  const bank = PAYMENT.bankName;
  const holder = PAYMENT.accountHolder;
  const accountNumber = PAYMENT.accountNumber;
  const payLink = payMethod === '카카오페이' ? PAYMENT.kakaoPayLink : PAYMENT.naverPayLink;
  const isAccount = payMethod === '계좌이체';

  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(accountNumber);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = accountNumber;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(ta);
      }
    }
    leftRef.current = true;
    setToast(true);
    window.setTimeout(() => setToast(false), 1800);
  };

  const payTitle =
    payMethod === '카카오페이' ? (
      <>
        <span className="inline-flex h-7 items-center gap-1 rounded-[14px] bg-[#FEE500] px-2.5 text-sm font-black text-[#191919]">
          <span className="flex h-[15px] w-[15px] items-center justify-center">
            <KakaoIcon size={15} />
          </span>
          <span className="leading-none">pay</span>
        </span>
        카카오페이 송금
      </>
    ) : payMethod === '네이버페이' ? (
      <>
        <span className="inline-flex h-7 items-center rounded-[14px] bg-[#03c75a] px-2.5 text-sm font-black text-white">
          N pay
        </span>
        네이버페이 송금
      </>
    ) : (
      '직접 계좌 이체'
    );

  return (
    <div className="relative mx-auto min-h-screen w-full max-w-[430px] bg-[#0b0a0e] pb-[120px] text-white">
      <BookHeader onBack={onBack} className="pt-3" />
      <div className="px-6 pt-5">
        <Progress step={2} className="mb-[22px]" />
        <span className="text-[13px] text-white/64">STEP 2 · 송금</span>
        <h1 className="mb-1 mt-1.5 flex items-center gap-2.5 text-[26px] font-black">{payTitle}</h1>
        <p className="mb-5 text-sm text-white/64">
          {name}님 · 티켓 {qty}매 · <b className="text-white">{won(total)}</b>
        </p>
        <div className="mb-5 mt-8 flex items-center gap-2.5 rounded-[14px] border border-[#e2564a]/45 bg-[#e2564a]/12 px-4 py-3 text-[13px] leading-[1.6] text-white/92">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-[52px] w-[52px] shrink-0 text-[#ff9a8f]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3.6 2.8 19.4a1 1 0 0 0 .87 1.5h16.66a1 1 0 0 0 .87-1.5L12 3.6Z" />
            <path d="M12 9.8v4.6" />
            <circle cx="12" cy="17.2" r=".6" fill="currentColor" />
          </svg>
          <p className="m-0 break-keep">
            송금 후 <b className="text-[#ff9a8f]">"최종 제출"</b> 버튼을 눌러주셔야 예매 확인이 가능해요. 송금을 마친 뒤 지금 화면으로 돌아와 최종 제출 버튼을 꼭 눌러주세요!
          </p>
        </div>

        {isAccount ? (
          <>
            <button
              type="button"
              onClick={copyAccount}
              className="flex w-full items-center justify-between rounded-2xl border-[1.5px] border-dashed border-[#f2efe8]/50 bg-[#16151b] px-[18px] py-4 text-left text-white"
            >
              <span className="flex flex-col gap-[3px]">
                <span className="text-xs text-white/64">
                  {bank} · 예금주 {holder}
                </span>
                <b className="text-lg tracking-[0.02em]">{accountNumber}</b>
              </span>
              <span className="inline-flex h-8 items-center gap-[5px] rounded-2xl bg-[#f2efe8] px-3 text-[12.5px] font-extrabold text-[#0b0a0e]">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <rect x="8" y="8" width="12" height="12" rx="2" />
                  <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
                </svg>
                복사
              </span>
            </button>
            <p className="mt-1.5 text-xs leading-[1.6] text-white/58">계좌번호를 누르면 복사돼요.</p>
          </>
        ) : (
          <>
            <a
              href={payLink}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                leftRef.current = true;
              }}
              className={`flex h-[54px] items-center justify-center rounded-2xl text-base font-extrabold ${
                payMethod === '카카오페이' ? 'bg-[#FEE500] text-[#191919]' : 'bg-[#03c75a] text-[#04140a]'
              }`}
            >
              {payMethod}로 {won(total)} 송금하기
            </a>
            <p className="mt-1.5 text-xs leading-[1.6] text-white/58">
              위 버튼을 누르면 송금페이지로 이동해요!
            </p>
          </>
        )}

        <div className="mt-[22px] rounded-[18px] border border-white/8 bg-[#16151b] p-[18px]">
          <ul className="m-0 flex list-disc flex-col gap-[7px] break-keep pl-[18px] text-[13px] leading-[1.6] text-white/78">
            {isAccount ? (
              <>
                <li>
                  이체를 마친 뒤 <b className="text-white">최종 제출</b>을 눌러주세요.
                </li>
                <li>입금자명은 예매자 이름과 같게 해주세요.</li>
                <li>입금 확인 후 24시간 이내에 안내 문자가 전송돼요.</li>
              </>
            ) : (
              <>
                <li>
                  송금을 마친 뒤 <b className="text-white">최종 제출</b>을 눌러주세요.
                </li>
                <li>입금자명은 예매자 이름과 같게 해주세요.</li>
                <li>입금 확인 후 24시간 이내에 입력하신 번호로 안내 문자가 전송돼요.</li>
                <li>연락이 오지 않으면 CONTACT 탭으로 문의해주세요.</li>
              </>
            )}
          </ul>
        </div>
      </div>

      {toast && (
        <div className="fixed inset-x-0 bottom-[120px] z-40 mx-auto flex max-w-[430px] justify-center">
          <span className="inline-flex h-10 items-center gap-2 rounded-[20px] bg-[#f2efe8] px-[18px] text-[13px] font-bold text-[#0b0a0e] shadow-[0_10px_30px_rgba(0,0,0,.4)]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1f8a4c" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="m5 12 5 5 9-10" />
            </svg>
            계좌번호가 복사되었어요
          </span>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-[56px] z-30 mx-auto w-full max-w-[430px] px-5">
        {error && (
          <p role="alert" className="mb-2 whitespace-pre-line rounded-xl bg-[#0b0a0e]/90 px-3 py-2 text-center text-[13px] leading-[1.6] text-[#ff8a7d]">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={onSubmit}
          disabled={submitting || done}
          className="flex h-[54px] w-full animate-[nudge_1.8s_ease-in-out_infinite] items-center justify-center rounded-2xl bg-[#f2efe8] text-base font-extrabold text-[#0b0a0e] disabled:animate-none disabled:opacity-60"
        >
          {submitting ? '제출 중…' : '최종 제출'}
        </button>
      </div>

      {askSubmit && !done && (
        <div className="fixed inset-0 z-50 bg-black/60">
          <div className="mx-auto h-full w-full max-w-[430px]">
            <div
              role="dialog"
              aria-labelledby="ask-t"
              className="absolute inset-x-6 top-[250px] mx-auto flex max-w-[382px] flex-col items-center gap-3 rounded-3xl bg-[#1b1a20] px-6 pb-[22px] pt-[30px] text-center"
            >
              <h2 id="ask-t" className="text-xl font-black">
                송금을 마치셨나요?
              </h2>
              <p className="text-sm leading-[1.7] text-white/78">
                <b className="text-white">‘최종 제출’을 눌러야</b> 예매가 접수돼요.
                <br />
                송금하셨다면 지금 제출해 주세요.
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setAskSubmit(false);
                  onSubmit();
                }}
                className="mt-2 h-[54px] w-full rounded-[27px] bg-[#f2efe8] text-base font-extrabold text-[#0b0a0e] disabled:opacity-60"
              >
                네, 최종 제출할게요
              </button>
              <button
                type="button"
                onClick={() => setAskSubmit(false)}
                className="h-11 w-full rounded-[22px] text-[14px] font-bold text-white/70"
              >
                아직 송금 전이에요
              </button>
            </div>
          </div>
        </div>
      )}

      {done && (
        <div className="fixed inset-0 z-50 bg-black/60">
          <div className="mx-auto h-full w-full max-w-[430px]">
            <div
              role="dialog"
              aria-labelledby="done-t"
              className="absolute inset-x-6 top-[250px] mx-auto flex max-w-[382px] flex-col items-center gap-3 rounded-3xl bg-[#1b1a20] px-6 pb-[22px] pt-[30px] text-center"
            >
              <span className="grid h-16 w-16 place-items-center rounded-full bg-[#e2564a]/15">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#e2564a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12 5 5 9-10" />
                </svg>
              </span>
              <h2 id="done-t" className="mt-1.5 text-xl font-black">
                제출이 완료되었어요
              </h2>
              <p className="text-sm leading-[1.7] text-white/78">
                예매해 주셔서 감사합니다!
                <br />
                <span className="text-[13px] text-white/60">안내 문자는 {formatPhone(phone)} 로 발송돼요.</span>
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2.5 h-[54px] w-full rounded-[27px] bg-[#f2efe8] text-base font-extrabold text-[#0b0a0e]"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────── 공통 조각들 ───────── */
function BookHeader({ onBack, className = '' }: { onBack: () => void; className?: string }) {
  return (
    <div className={`relative flex items-center gap-2.5 px-4 pt-4 ${className}`}>
      <button type="button" aria-label="뒤로" onClick={onBack}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="m15 5-7 7 7 7" />
        </svg>
      </button>
      <span className="text-base font-extrabold">Early Bird Ticket</span>
    </div>
  );
}

function Progress({ step, className = '' }: { step: 1 | 2; className?: string }) {
  return (
    <div className={`flex gap-1.5 ${className}`} aria-label={`2단계 중 ${step}단계`}>
      <i className="h-[3px] flex-1 rounded-sm bg-[#e2564a]" />
      <i className={`h-[3px] flex-1 rounded-sm ${step === 2 ? 'bg-[#e2564a]' : 'bg-white/20'}`} />
    </div>
  );
}

function Divider() {
  return <div className="h-2 bg-[#141318]" />;
}

function ErrorText({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p role="alert" className={`mt-1.5 text-xs text-[#ff8a7d] ${className}`}>
      {children}
    </p>
  );
}

function inputCls(bad: boolean) {
  return `box-border h-12 w-full rounded-xl border bg-[#1b1a21] px-3.5 text-[15px] text-white outline-none placeholder:text-white/50 focus:border-white/85 ${
    bad ? 'border-[#ff7a6b]' : 'border-white/14'
  }`;
}

function PayBadge({ method }: { method: PayMethod }) {
  if (method === '카카오페이')
    return (
      <span className="inline-flex h-[22px] items-center gap-[3px] rounded-[11px] bg-[#FEE500] px-2 text-[11px] font-black text-[#191919]">
        <span className="flex h-3 w-3 items-center justify-center">
          <KakaoIcon size={12} />
        </span>
        <span className="leading-none">pay</span>
      </span>
    );
  if (method === '네이버페이')
    return (
      <span className="inline-flex h-[22px] items-center rounded-[11px] bg-[#03c75a] px-2 text-[11px] font-black text-white">
        N pay
      </span>
    );
  return null;
}
