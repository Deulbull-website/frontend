// 정기공연(설야) 관객용 API 모음 — 노션 "들불 정기공연 API 명세서" 기준.
// 서버 주소는 ApplyForm과 동일하게 VITE_API_BASE_URL(없으면 nip.io 주소)을 씁니다.
export const API_BASE = import.meta.env.VITE_API_BASE_URL || 'https://43-202-195-222.nip.io';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch {
    // 네트워크 자체가 안 되는 경우(서버 다운, 오프라인 등)
    throw new ApiError(0, '서버에 연결할 수 없습니다. 네트워크 상태를 확인해주세요.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string; code?: string } | null;
    throw new ApiError(res.status, body?.message ?? `요청 실패 (${res.status})`, body?.code);
  }
  return (await res.json()) as T;
}

/* ───────── 예매 ───────── */

export type PayMethod = '네이버페이' | '카카오페이' | '계좌이체';

export interface ReservationRequest {
  name: string;
  phone: string; // 숫자만 11자리 (예: 01012341234)
  ticketCount: number; // 1~99
  payMethod: PayMethod;
}

// 명세의 응답 예시는 { id, totalPrice, status } 이고, 설명에는 결제수단별 입금 안내
// (송금 링크 payLink / 계좌이체는 입금 계좌)를 함께 내려준다고 되어 있어서 나머지 필드는 선택값으로 둠.
// 실제 응답의 필드 이름이 다르면 이 타입과 TicketBook.tsx의 payLink/account 부분만 고치면 됨.
export interface ReservationResponse {
  id: number;
  totalPrice: number;
  status: string;
  payLink?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  accountHolder?: string | null;
}

export function createReservation(body: ReservationRequest) {
  return request<ReservationResponse>('/api/reservations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/* ───────── QR 티켓 ───────── */

export interface TicketResponse {
  name: string;
  ticketCount: number;
  enteredCount: number;
  remaining: number;
  status: string; // '입금확인' | '입금대기'
  concert: {
    title: string;
    performedAt: string;
    startTime?: string;
    entranceTime?: string;
    venue?: string;
    venueAddress?: string;
  };
}

export function getTicket(ticketToken: string) {
  return request<TicketResponse>(`/api/tickets/${encodeURIComponent(ticketToken)}`);
}

/* ───────── 셋리스트 · 곡/팀 ───────── */

export interface Song {
  id: number;
  sortOrder: number;
  title: string;
  artist: string;
  genre?: string | null;
  isCurrent: boolean;
  teamProfileImageUrl?: string | null;
}

export interface SongMember {
  name: string;
  part: string;
  profileImageUrl?: string | null;
  instagramId?: string | null;
  message?: string | null;
}

export interface SongDetail {
  id: number;
  title: string;
  artist: string;
  genre?: string | null;
  teamProfileImageUrl?: string | null;
  members: SongMember[];
}

export function getSongs() {
  return request<Song[]>('/api/songs');
}

export function getSong(songId: number | string) {
  return request<SongDetail>(`/api/songs/${encodeURIComponent(String(songId))}`);
}


/* ───────── 스태프 (로그인 쿠키 필요: 모든 호출에 credentials: 'include') ───────── */

const WITH_COOKIE: RequestInit = { credentials: 'include' };

export function staffLogin(password: string) {
  return request<{ role: string }>('/api/auth/login', {
    ...WITH_COOKIE,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: '스태프', password }),
  });
}

export interface StaffTicketResponse {
  canEnter: boolean;
  reason?: 'NOT_FOUND' | 'NOT_PAID' | 'ALL_ENTERED';
  name?: string;
  ticketCount?: number;
  enteredCount?: number;
  remaining?: number;
  payMethod?: string;
  totalPrice?: number;
  status?: string;
  entries?: { count: number; enteredAt: string }[];
}

export function getStaffTicket(ticketToken: string) {
  return request<StaffTicketResponse>(`/api/staff/tickets/${encodeURIComponent(ticketToken)}`, WITH_COOKIE);
}

export function enterStaffTicket(ticketToken: string, count: number) {
  return request<{ enteredCount: number; remaining: number }>(
    `/api/staff/tickets/${encodeURIComponent(ticketToken)}/entries`,
    {
      ...WITH_COOKIE,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count }),
    },
  );
}


/* ───────── 챗봇 ───────── */

export interface ChatbotResponse {
  answer: string;
  answerType: 'DB' | 'INFO' | 'INQUIRY' | 'CLARIFY';
  images?: { url: string; alt: string }[]; // 공연장 배치도 등 (없으면 필드 자체가 없음)
  links?: { label: string; path: string }[]; // 출연자·곡 질문일 때 팀 상세로 가는 사이트 안 경로
}

export function askChatbot(message: string) {
  return request<ChatbotResponse>('/api/chatbot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
}
