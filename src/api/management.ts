import { ApiError, type Song, type SongMember } from './concert';

const API_BASE = (import.meta.env.VITE_MANAGEMENT_API_BASE_URL || (import.meta.env.DEV ? '' : 'https://api.deulbull.store')).replace(/\/+$/, '');
let reservationReadSequence = 0;

function reservationReadParams(params: Record<string, string> = {}) {
  // Keep each live read distinct even if a proxy has an earlier request in flight.
  return new URLSearchParams({ ...params, _read: `${Date.now()}-${++reservationReadSequence}` });
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new ApiError(0, '서버에 연결할 수 없습니다. 백엔드 실행 상태를 확인해주세요.');
  }
  const body = await response.json().catch(() => null) as T | null;
  if (!response.ok) {
    const error = body as { message?: string; code?: string } | null;
    throw new ApiError(response.status, error?.message ?? `요청 실패 (${response.status})`, error?.code);
  }
  if (body === null) throw new ApiError(response.status, '서버 응답을 읽을 수 없습니다.');
  return body;
}

function jsonBody(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export type Role = '관리자' | '스태프';

interface AuthResponse {
  role: Role;
}

function authenticated<T>(path: string, init?: RequestInit) {
  return request<T>(path, { ...init, credentials: 'include', cache: 'no-store' });
}

export function getSession() {
  return authenticated<AuthResponse>('/api/auth/me');
}

export function getPerformanceSongs(signal?: AbortSignal) {
  return request<Song[]>('/api/songs', { cache: 'no-store', signal });
}

export type SongDirection = 'prev' | 'next';

export function moveCurrentSong(direction: SongDirection) {
  return authenticated<Song>('/api/admin/songs/current', jsonBody('PATCH', { direction }));
}

// 현재 곡 표시를 모두 지워 "공연 시작 전" 상태로 되돌림
export function clearCurrentSong() {
  return authenticated<Song[]>('/api/admin/songs/current', { method: 'DELETE' });
}

export function login(role: Role, password: string) {
  return authenticated<AuthResponse>('/api/auth/login', jsonBody('POST', { role, password }));
}

export interface StaffEntryRecord {
  count: number;
  enteredAt: string;
}

interface StaffEntryCounts {
  enteredCount: number;
  remaining: number;
  entries?: StaffEntryRecord[];
}

interface StaffReservation extends StaffEntryCounts {
  name: string;
  ticketCount: number;
}

export type StaffTicketStatus =
  | (StaffReservation & { canEnter: true })
  | { canEnter: false; reason: 'NOT_FOUND' }
  | (StaffReservation & { canEnter: false; reason: 'NOT_PAID' })
  | (StaffReservation & { canEnter: false; reason: 'ALL_ENTERED' });

function staffTicketPath(token: string) {
  return `/api/staff/tickets/${encodeURIComponent(token)}`;
}

export function getStaffTicket(token: string, signal?: AbortSignal) {
  return authenticated<StaffTicketStatus>(staffTicketPath(token), { signal });
}

export function confirmStaffEntry(token: string, count: number) {
  return authenticated<StaffEntryCounts>(`${staffTicketPath(token)}/entries`, jsonBody('POST', { count }));
}

export interface ReservationEdit {
  name: string;
  phone: string;
  ticketCount: number;
}

export interface AdminReservation extends ReservationEdit {
  id: number;
  status: '입금대기' | '입금확인';
  totalPrice: number;
  payMethod: string;
  enteredCount: number;
  smsStatus: '미발송' | '발송완료' | '실패';
  createdAt: string;
}

export function getReservations(query: string, signal?: AbortSignal) {
  const params = reservationReadParams({ q: query });
  return authenticated<{ items: AdminReservation[] }>(`/api/admin/reservations?${params}`, { signal });
}

export interface SmsTemplate {
  subject: string;
  text: string;
}

export function getSmsTemplate(signal?: AbortSignal) {
  return authenticated<SmsTemplate & { ticketLinkPreview: string }>('/api/admin/sms/template', { signal });
}

export function sendTicketMessages(template?: SmsTemplate) {
  return authenticated<{ total: number; sent: number; failed: number }>(
    template ? '/api/admin/sms/send-tickets-with-template' : '/api/admin/sms/send-tickets',
    template ? jsonBody('POST', template) : { method: 'POST' },
  );
}

export function resendTicketMessage(id: number, template?: SmsTemplate) {
  return authenticated<{ smsStatus: AdminReservation['smsStatus'] }>(
    template ? `/api/admin/sms/resend-with-template/${id}` : `/api/admin/reservations/${id}/sms/resend`,
    template ? jsonBody('POST', template) : { method: 'POST' },
  );
}

export interface TicketMessageLog {
  status: AdminReservation['smsStatus'];
  failReason: string | null;
  sentAt: string;
}

export function getTicketMessageLogs(id: number, signal?: AbortSignal) {
  return authenticated<TicketMessageLog[]>(`/api/admin/reservations/${id}/sms-logs?${reservationReadParams()}`, { signal });
}

export function updateReservation(id: number, fields: Partial<ReservationEdit>) {
  return authenticated<{ totalPrice: number; ticketCount: number; tokenReissued: boolean }>(
    `/api/admin/reservations/${id}`, jsonBody('PATCH', fields),
  );
}

export function cancelReservation(id: number) {
  return authenticated<{ deleted: boolean }>(`/api/admin/reservations/${id}`, { method: 'DELETE' });
}

export function setPaymentStatus(id: number, status: AdminReservation['status']) {
  return authenticated<AdminReservation>(`/api/admin/reservations/${id}/payment`, jsonBody('PATCH', { status }));
}

interface EntryCounts {
  enteredCount: number;
  remaining: number;
}

export function setEnteredCount(id: number, enteredCount: number) {
  return authenticated<EntryCounts>(`/api/admin/reservations/${id}/entered-count`, jsonBody('PATCH', { enteredCount }));
}

export interface TeamLink {
  id: number;
  title: string;
  artist: string;
  editUrl: string;
}

export async function getTeamLinks() {
  const links = await authenticated<TeamLink[]>('/api/admin/teams');
  if (!import.meta.env.DEV) return links;

  return links.map((team) => ({
    ...team,
    editUrl: window.location.origin + new URL(team.editUrl).pathname,
  }));
}

interface TeamMember extends SongMember {
  memberId: number;
}

export interface TeamEdit {
  songId: number;
  title: string;
  artist: string;
  genre: string | null;
  profileImageUrl: string | null;
  members: TeamMember[];
}

type TeamChanges = {
  profileImageUrl?: string | null;
  members?: (Pick<TeamMember, 'memberId'> & Partial<Pick<TeamMember, 'profileImageUrl' | 'instagramId' | 'message'>>)[];
};

function teamPath(token: string) {
  return `/api/team-edit/${encodeURIComponent(token)}`;
}

export function getTeam(token: string) {
  return request<TeamEdit>(teamPath(token), { cache: 'no-store' });
}

export function updateTeam(token: string, changes: TeamChanges) {
  return request<TeamEdit>(teamPath(token), jsonBody('PATCH', changes));
}

export function uploadTeamImage(token: string, file: File) {
  const body = new FormData();
  body.append('file', file);
  return request<{ imageUrl: string }>(`${teamPath(token)}/images`, { method: 'POST', body });
}

export function getTeamImageSrc(imageUrl?: string | null) {
  if (!imageUrl) return undefined;
  const uploadedImage = imageUrl.match(/^(?:https?:\/\/[^/]+)?(\/api\/team-images\/\d+\/[a-f0-9-]{36}\.(?:jpg|png|webp))$/);
  // Load uploaded files from the API hosting this edit session, even if the stored URL names another host.
  return uploadedImage ? `${API_BASE}${uploadedImage[1]}` : imageUrl;
}
