import { Link } from 'react-router-dom';
import Nav from '../components/Nav';
import FallbackImage from '../components/FallbackImage';
import {
  BOOKING_ALWAYS_OPEN_IN_DEV,
  CONCERT,
  KAKAO_URL,
  bookingState,
  ddayLabel,
  daysUntil,
  useNow,
  won,
} from '../lib/concert';

const NOTICES = [
  '개인정보를 오타 없이 정확하게 입력해 주세요.',
  '제출 후에는 수정이 불가능하므로, 수정이 필요한 경우 새로 작성해 주세요.',
  '얼리버드 예매는 12/18(금)까지 가능합니다.',
  '문의 사항은 CONTACT 탭 또는 인스타 DM을 이용해 주세요.',
  '입금 확인 후 24시간 이내에 예매 확인 문자가 발송됩니다.',
  '입금 후 확인 문자를 받지 못하신 경우, 카카오톡으로 문의해 주세요.',
];

// TICKET 탭 — 공연 정보 + 하단 고정 예매 바
export default function Ticket() {
  const now = useNow();
  const state = bookingState(now);
  const canBook = state === 'open' || BOOKING_ALWAYS_OPEN_IN_DEV;
  const deadlineDays = daysUntil(CONCERT.earlyBirdDeadlineDay, now);

  return (
    <div className="relative mx-auto min-h-screen w-full max-w-[430px] bg-[#0b0a0e] pb-[190px] text-white">
      <Nav />

      <div className="px-6 pt-[22px]">
        <p className="m-0 mb-3.5 text-xl font-black">Ticket</p>
        <h1 className="mt-0.5 text-[34px] font-black leading-[1.1] tracking-[0.06em]">
          {CONCERT.title}
          <span className="ml-2 text-[0.5em] font-light tracking-[0.1em] opacity-75">{CONCERT.titleHanja}</span>
        </h1>

        <div className="mt-4 grid grid-cols-[122px_minmax(0,1fr)] gap-[18px]">
          <FallbackImage
            src="/images/poster/poster-front.jpg"
            alt="포스터"
            placeholder="포스터"
            className="h-[172px] w-[122px] rounded-[10px]"
          />
          <dl className="m-0 grid grid-cols-[62px_minmax(0,1fr)] content-start gap-y-[18px] text-[13.5px]">
            <dt className="text-white/64">관람 시간</dt>
            <dd>{CONCERT.durationMin}분</dd>
            <dt className="text-white/64">가격</dt>
            <dd>
              {/* 관람 시간(180분)과 같은 글씨 크기·굵기 */}
              <span>{won(CONCERT.price)}</span>
              <br />
              <span className="text-xs text-white/64">현장 {won(CONCERT.onSitePrice)}</span>
            </dd>
            <dt className="text-white/64">장소</dt>
            <dd>{CONCERT.venue}</dd>
          </dl>
        </div>
      </div>

      <div className="mx-6 mt-[22px] grid grid-cols-2 gap-y-3.5 border-y border-white/10 py-4">
        <InfoCell label="공연 시작" value={CONCERT.showStartLabel} />
        <InfoCell label="관객 입장" value={CONCERT.doorLabel} />
        <div className="col-span-2">
          <InfoCell label="얼리버드 예매" value={`${CONCERT.earlyBirdLabel}`} />
        </div>
      </div>

      <div className="px-6 pt-[18px]">
        <p className="mb-2.5 text-sm font-extrabold">안내사항</p>
        <ul className="m-0 flex list-disc flex-col gap-[7px] pl-[18px] text-[12.5px] leading-[1.6] text-white/78">
          {NOTICES.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>

      {/* 하단 고정 바 — D-day + 카카오톡 문의 + 예매하기 */}
      <div className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[430px] animate-[bar-up_0.6s_cubic-bezier(0.22,1,0.36,1)_both] border-t border-white/10 bg-[#0b0a0e] px-5 pb-[30px] pt-4">
        <div className="mb-2.5 flex items-baseline justify-between">
          <span className="text-xs text-white/64">
            {deadlineDays >= 0 ? '얼리버드 마감까지' : '얼리버드 예매가 마감되었어요'}
          </span>
          {deadlineDays >= 0 && (
            <span className="font-['Bebas_Neue',_Impact,_sans-serif] text-[26px] tracking-[0.04em] text-[#e2564a]">
              {ddayLabel(CONCERT.earlyBirdDeadlineDay, now)}
            </span>
          )}
        </div>
        <div className="grid grid-cols-[54px_minmax(0,1fr)] gap-2.5">
          <a
            href={KAKAO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="카카오톡으로 문의하기"
            className="flex h-[54px] w-[54px] items-center justify-center rounded-[14px] bg-[#FEE500] text-[#191919]"
          >
            <KakaoIcon size={24} />
          </a>
          {canBook ? (
            <Link
              to="/ticket/book"
              className="flex h-[54px] items-center justify-center rounded-[14px] bg-[#f2efe8] text-base font-extrabold text-[#0b0a0e]"
            >
              예매하기
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className="h-[54px] rounded-[14px] bg-white/10 text-[15px] font-bold text-white/55"
            >
              {state === 'before' ? '12.06 (일) 00:00 예매 오픈' : '예매가 마감되었어요'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-xs text-white/64">{label}</span>
      <p className="mt-1 text-[15px] font-extrabold">{value}</p>
    </div>
  );
}

export function KakaoIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 4C6.9 4 3 7.1 3 11c0 2.5 1.7 4.7 4.2 5.9l-.9 3.3c-.1.3.3.6.6.4l3.9-2.6c.4 0 .8.1 1.2.1 5.1 0 9-3.1 9-7.1S17.1 4 12 4Z"
        fill="currentColor"
      />
    </svg>
  );
}
