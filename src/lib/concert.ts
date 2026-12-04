// 정기공연(설야) 화면에서 공통으로 쓰는 고정 정보와 날짜 계산.
// 공연 정보가 바뀌면 이 파일만 고치면 됩니다.
import { useEffect, useState } from 'react';

export const CONCERT = {
  title: '설야',
  titleHanja: '雪夜',
  subtitle: '들불 26-2 정기공연',
  venue: '플렉스 라운지',
  durationMin: 180,
  price: 5000, // 얼리버드(온라인) 1인 가격 — 서버도 5,000원 고정
  onSitePrice: 6000, // 현장 예매 1인 가격 (안내용, API 대상 아님)
  showStartLabel: '12.20 (일) 17:00',
  showStartDateLabel: '2026.12.20 (일) 17:00',
  doorLabel: '16:30',
  earlyBirdLabel: '~ 12.18 (금)까지',
  // 한국 시간(+09:00) 기준 시각
  showStartAt: '2026-12-20T17:00:00+09:00',
  bookingOpenAt: '2026-12-04T00:00:00+09:00',
  bookingCloseAt: '2026-12-19T00:00:00+09:00', // 12-18 23:59:59까지 가능
  earlyBirdDeadlineDay: '2026-12-18T00:00:00+09:00', // D-day 계산용 (마감 날짜)
} as const;

// 문의용 카카오톡 오픈채팅 (메뉴 CONTACT와 동일)
export const KAKAO_URL = 'https://open.kakao.com/o/sAIy1UKi';

// 송금 안내 — 결제수단별 실제 입금처 (바뀌면 이 부분만 고치면 됨)
export const PAYMENT = {
  // 카카오페이: 송금 링크
  kakaoPayLink: 'https://qr.kakaopay.com/Ej7quQBPs',
  // 네이버페이: 송금 QR을 스캔하면 열리는 링크 (QR 이미지에 담긴 주소)
  naverPayLink:
    'https://pay.naver.com/remit/qr/inflow?v=1&a=3333259297739&c=090&d=9adbf8919596cf4ab138f8ce0d2582e5',
  // 직접 계좌 이체
  bankName: '카카오뱅크',
  accountHolder: '박지민',
  accountNumber: '3333259297739',
};

// 한국 시간 기준 "며칠 뒤인지" (오늘이면 0, 지났으면 음수)
function kstDayNumber(ms: number) {
  return Math.floor((ms + 9 * 3600 * 1000) / 86400000);
}
export function daysUntil(targetIso: string, nowMs: number) {
  return kstDayNumber(new Date(targetIso).getTime()) - kstDayNumber(nowMs);
}
export function ddayLabel(targetIso: string, nowMs: number) {
  const d = daysUntil(targetIso, nowMs);
  if (d > 0) return `D-${d}`;
  if (d === 0) return 'D-DAY';
  return `D+${-d}`;
}

// 예매 오픈(12/6) 전 제한은 없앰 — 마감 시각이 지나기 전까지는 항상 예매 가능
export type BookingState = 'open' | 'closed';
export function bookingState(nowMs: number): BookingState {
  if (nowMs >= new Date(CONCERT.bookingCloseAt).getTime()) return 'closed';
  return 'open';
}

// 개발 서버(npm run dev)에서는 예매 기간이 아니어도 화면을 확인할 수 있게 항상 열어둠
export const BOOKING_ALWAYS_OPEN_IN_DEV = import.meta.env.DEV;

export function won(n: number) {
  return `${n.toLocaleString('ko-KR')}원`;
}

export function formatPhone(digits: string) {
  const d = digits.replace(/\D/g, '');
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  return d;
}

// "2026-12-20" → "12.20 (일)"
export function shortDateLabel(isoDate: string) {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00+09:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  const day = ['일', '월', '화', '수', '목', '금', '토'][new Date(d.getTime() + 9 * 3600 * 1000).getUTCDay()];
  const m = String(new Date(d.getTime() + 9 * 3600 * 1000).getUTCMonth() + 1).padStart(2, '0');
  const dd = String(new Date(d.getTime() + 9 * 3600 * 1000).getUTCDate()).padStart(2, '0');
  return `${m}.${dd} (${day})`;
}

// 1분마다 갱신되는 현재 시각 (D-day, 예매 기간 표시용)
export function useNow(intervalMs = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

// (파일은 public/images/album/ — 곡 제목 → 파일 번호)
const ALBUM_IMAGE: Record<string, string> = {
  'Pray': '01', '"RBF"': '02', 'S.A.D': '03', 'Broken Wedding': '04', '크리스마스 송': '05', 'Lilac': '06',
  '화석의 노래': '07', 'All I Want for Christmas Is You': '08', 'Stand Up!': '09', '아카시아': '10',
  '토마토 살인사건': '11', 'Psychomania': '12', '몽유병': '13', '얼음요새': '14', '역광': '15', 'PARTY': '16',
  'Lonely Night': '17', 'cherry flavoured love inside your heart': '18', '맛있는 술': '19', '나쁜아이': '20',
  'Feathers': '21', 'Pretender': '22',
};
export function albumImage(song: { title: string }) {
  const n = ALBUM_IMAGE[song.title];
  return n ? `/images/album/${n}.jpg` : null;
}

export function youtubeVideoId(value?: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

    const [, section, pathId] = url.pathname.split('/');
    let id: string | null | undefined;
    if (url.hostname === 'youtu.be') {
      id = section;
    } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname)) {
      id = section === 'watch' ? url.searchParams.get('v') : undefined;
      if (['embed', 'shorts', 'live'].includes(section)) id = pathId;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

// QR에 담는 스태프 입장 처리 화면 주소 (뒤에 /{티켓 토큰}). 스태프가 폰 카메라로 찍으면 바로 열림
export const STAFF_QR_BASE = 'https://deulbull.store/staff/tickets';

export const PLAYLIST_URL =
  'https://youtube.com/playlist?list=PLHNUxCpY0ohc&si=bdKVzw17fJgzvDfA';
