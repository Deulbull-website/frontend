// 정기공연(설야) 화면에서 공통으로 쓰는 고정 정보와 날짜 계산.
// 공연 정보가 바뀌면 이 파일만 고치면 됩니다.
import { useEffect, useState } from 'react';
import type { Song, SongMember } from '../api/concert';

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
  bookingOpenAt: '2026-12-06T00:00:00+09:00',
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

export type BookingState = 'before' | 'open' | 'closed';
export function bookingState(nowMs: number): BookingState {
  if (nowMs < new Date(CONCERT.bookingOpenAt).getTime()) return 'before';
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

// 서버에서 곡 목록을 아직 못 받았거나(로딩 중·연결 실패) 서버에 곡이 비어 있을 때 대신 보여주는
// 셋리스트 22곡. 서버에 같은 순서로 곡이 들어 있으면 서버 데이터가 우선이고, 이 목록은 쓰이지 않음.
// 기존 곡 ID는 배열 위치로 유지하고 공연 순서는 아래에서 지정한다.
// [아티스트, 제목, 보컬, 기타1, 기타2, 베이스, 드럼, 키보드] — '-' 또는 빈 칸은 해당 파트 없음, 키보드가 여러 명이면 쉼표로 구분
type Row = [string, string, string, string, string, string, string, string];
const FALLBACK_LIST: Row[] = [
  ['Tommy heavenly6', 'Pray', '민정기', '전지혜', '-', '조범규', '전혜윤', '-'],
  ['The Volunteers', 'RBF', '정예진', '우상우', '김도연', '김민지', '강동호', '-'],
  ['The Volunteers', 'S.A.D', '민정기', '김도연', '김나경', '최은실', '윤시원', '-'],
  ['The Volunteers', 'Broken Wedding', '최수아', '김나경', '이성준', '김영기', '최혜린', '-'],
  ['Back number', '크리스마스 송', '최수아', '김성연', '-', '이다영', '박지상', '박민지'],
  ['Mrs. green apple', 'lilac', '한원채', '주은찬', '예현진', '한인교', '권연준', '김명진'],
  ['브로큰발렌타인', '화석의 노래', '김서휘', '오교진', '이성준', '조윤교', '김소은', '-'],
  ['Mariah Carey', 'All I Want for Christmas Is You', '박서현', '현서빈', '-', '임체영', '신하영', '이정진, 박민지'],
  ['터치드', 'Stand up!', '조현정', '주은찬', '현서빈', '박진영', '박지민', '노종연'],
  ['쏜애플', '아카시아', '김서휘', '양정재', '조영채', '전유안', '강동호', '박민지'],
  ['데카당', '토마토 살인사건', '임가영', '양정재', '임가영', '조범규', '강동호', '-'],
  ['김뜻돌', 'Psychomania', '정예진', '우상우', '정예진', '김민지', '권연준', '-'],
  ['로맨틱펀치', '몽유병', '한원채', '조영채', '전지혜', '박도윤', '정원석', '이정진'],
  ['터치드', '얼음요새', '박서현', '염지훈', '박서현', '김리아', '권연준', '이은서'],
  ['ADO/Vaundy', '역광', '임가영', '양정재', '-', '최민준', '강동호', '-'],
  ['KARDI(카디)', 'PARTY', '이재인', '조영채', '김나경', '김리아', '박지민', '주은찬'],
  ['부활', 'Lonely Night', '조현정', '이성준', '예현진', '임체영', '김소은', '안혜린'],
  ['wave to earth', 'cherry flavoured love inside your heart', '박지환', '김수현', '김도연', '이재현', '유민지', '김명진'],
  ['혁오', '맛있는 술', '김우식', '주은찬', '임종욱', '전유안', '박지민', ''],
  ['크리스탈 티', '나쁜아이', '이재인', '오교진', '임종욱', '김영기', '박지민', '-'],
  ['리도어', 'Feathers', '박지환', '예현진', '-', '이재현', '강동호', '노종연, 박민지'],
  ['Official髭男dism', 'Pretender', '임가영', '김영지', '-', '최민준', '김소은', '남민지, 이은서'],
];
const PART_LABELS = ['보컬', '기타1', '기타2', '베이스', '드럼', '키보드'];

// 팀 정보 장르는 전 곡 J-Rock
export const SONG_GENRE = 'J-Rock';

const PERFORMANCE_SONG_IDS = [
  12, 2, 3, 4, 16, 13, 1, 20, 7, 17, 6, 9, // 1부
  14, 5, 18, 21, 8, 22, 15, 11, 10, 19, // 2부
];

export const FALLBACK_SONGS: Song[] = PERFORMANCE_SONG_IDS.map((id, index) => {
  const [artist, title] = FALLBACK_LIST[id - 1];
  return {
    id,
    sortOrder: index + 1,
    title,
    artist,
    genre: SONG_GENRE,
    // 서버 데이터가 없을 때 첫 곡을 재생 중(LIVE)으로 표시
    isCurrent: index === 0,
    teamProfileImageUrl: null,
  };
});

// 멤버의 인스타 ID와 한 줄 소개 — "곡 번호-이름" 기준. 채워 넣으면 팀 상세 카드에 자동으로 나옴
// (카드에는 보컬·기타만 보임). 지금 1번 곡(Pray) 값은 디자인 확인용 예시임.
const MEMBER_EXTRAS: Record<string, { instagramId?: string; message?: string }> = {
  '1-민정기': { instagramId: 'jeonggi_vocal', message: '첫 무대, 떨리지만 제일 즐겁게 부를게요!' },
  '1-전지혜': { instagramId: 'jihye_guitar', message: '기타 소리로 설야의 밤을 가득 채울게요.' },
  '1-조범규': { instagramId: 'beomgyu_bass', message: '묵직하게 받쳐줄게요.' },
  '1-전혜윤': { instagramId: 'hyeyun_drum', message: '박자는 제게 맡기세요!' },
};

// 곡 id별 기본 멤버 (서버에 멤버가 아직 없을 때 팀 정보 화면에 보여줌)
export function fallbackMembers(songId: number): SongMember[] {
  const row = FALLBACK_LIST[songId - 1];
  if (!row) return [];
  const members: SongMember[] = [];
  row.slice(2).forEach((cell, p) => {
    cell
      .split(',')
      .map((n) => n.trim())
      .filter((n) => n && n !== '-')
      .forEach((name) => members.push({ name, part: PART_LABELS[p], ...MEMBER_EXTRAS[`${songId}-${name}`] }));
  });
  return members;
}

// 곡 재생(원곡 듣기) 링크 — 모든 곡이 같은 영상으로 연결됨 (곡마다 다르게 하려면 API에 링크 필드가 필요)
export const SONG_YOUTUBE_URL = 'https://youtu.be/q6rj0VSGHwg?si=X_WKRE2tAe7kSmBS';
// 팀 상세 화면에서 바로 재생하는 영상의 유튜브 ID (위 링크의 영상과 같음)
export const YOUTUBE_VIDEO_ID = 'q6rj0VSGHwg';
// 셋리스트 "전체 재생" 유튜브 재생목록
export const PLAYLIST_URL =
  'https://youtube.com/playlist?list=PLqE8C6pHDigFYlIRrihOBo9z5XBResZlC&si=x-hYgFERQfwbhIq3';
