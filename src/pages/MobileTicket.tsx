import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ApiError, getTicket, type TicketResponse } from '../api/concert';
import { CONCERT, STAFF_QR_BASE, shortDateLabel } from '../lib/concert';

// 문자로 받은 링크(/t/:ticketToken)로 열리는 모바일 QR 티켓.
// QR에는 토큰만 담고, 이름·인원은 서버에서 한 번 불러옴.
// 입장 현황(몇 명 입장했는지)은 QR을 스캔한 스태프용 화면(비밀번호 입력)에서만 보므로 여기서는 보여주지 않고,
// 관객이 QR만 보여주는 화면이라 주기적으로 다시 불러오지도 않음
export default function MobileTicket() {
  const { ticketToken = '' } = useParams();
  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [error, setError] = useState<'notfound' | 'network' | null>(null);

  useEffect(() => {
    let cancelled = false;
    getTicket(ticketToken)
      .then((t) => {
        if (cancelled) return;
        setTicket(t);
        setError(null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof ApiError && e.status === 404 ? 'notfound' : 'network');
      });
    return () => {
      cancelled = true;
    };
  }, [ticketToken]);

  const paid = ticket?.status !== '입금대기';

  return (
    <div className="mx-auto min-h-screen w-full max-w-[430px] bg-[#060608] pb-12 text-white">
      <div className="h-9" />
      {error === 'notfound' ? (
        <Message title="유효하지 않은 티켓이에요" body="링크가 잘못되었거나 취소된 예매예요. 카카오톡으로 문의해 주세요." />
      ) : !ticket ? (
        <Message title={error === 'network' ? '서버에 연결할 수 없어요' : '티켓을 불러오는 중…'} body={error === 'network' ? '네트워크 상태를 확인하고 다시 열어주세요.' : ''} />
      ) : (
        <>
          <div className="mx-7 overflow-hidden rounded-[22px] bg-[#f2efe8] text-[#0b0a0e] shadow-[0_30px_70px_rgba(226,86,74,.25)]">
            <div className="relative overflow-hidden bg-[linear-gradient(135deg,#c4460f,#e2564a_55%,#f2b25a)] px-[22px] pb-5 pt-[22px] text-white">
              <svg
                width="140"
                height="140"
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="absolute -right-6 -top-[18px] opacity-[0.18]"
              >
                <path
                  d="M12 1.5c.9 3.6 5.6 5.6 5.6 11.4A5.6 5.6 0 0 1 6.4 12.9c0-2.3 1.1-4 2.3-5.1.1 2.2 1.1 3.4 2.4 3.6-.5-3.4.2-6.6.9-9.9Z"
                  fill="#fff"
                />
              </svg>
              <span className="text-[11px] font-bold tracking-[0.24em]">2026-2 DEULBULL CONCERT</span>
              <h1 className="mb-0.5 mt-1.5 text-[38px] font-black leading-[1.1] tracking-[0.06em]">
                {CONCERT.title}
                <span className="ml-2 text-[0.5em] font-light tracking-[0.1em] opacity-75">{CONCERT.titleHanja}</span>
              </h1>
              <span className="text-xs font-medium">들불 정기공연 모바일 티켓</span>
            </div>

            <div className="flex flex-col items-center gap-3 px-[22px] pb-[18px] pt-[22px]">
              {paid ? (
                <div
                  role="img"
                  aria-label="입장 QR 코드"
                  className="box-border h-[170px] w-[170px] rounded-xl bg-white p-2.5"
                >
                  <QRCodeSVG value={`${STAFF_QR_BASE}/${ticketToken}`} size={150} fgColor="#0b0a0e" bgColor="#ffffff" level="M" />
                </div>
              ) : (
                // 입금 확인 전에는 QR 대신 안내를 보여줌
                <div className="box-border flex h-[170px] w-[170px] flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#0b0a0e]/25 bg-white text-center">
                  <b className="text-base text-[#b8361f]">입금 확인 전</b>
                  <span className="text-[12px] leading-[1.5] text-[#0b0a0e]/65">
                    입금이 확인되면
                    <br />
                    QR이 나타나요
                  </span>
                </div>
              )}
              <div className="text-center">
                <b className="text-lg">{ticket.name}님</b>
                <p className="mt-1 text-[13px] text-[#0b0a0e]/70">
                  {ticket.ticketCount}매
                </p>
              </div>
            </div>

            {/* 절취선 + 양옆 홈 */}
            <div className="relative mx-4 h-0 border-t-2 border-dashed border-[#0b0a0e]/20">
              <span className="absolute -left-[30px] -top-[13px] h-6 w-6 rounded-full bg-[#060608]" />
              <span className="absolute -right-[30px] -top-[13px] h-6 w-6 rounded-full bg-[#060608]" />
            </div>

            <div className="grid grid-cols-3 px-[22px] pb-5 pt-4 text-xs">
              <TicketCell label="날짜" value={shortDateLabel(ticket.concert.performedAt)} />
              <TicketCell label="입장" value={`${CONCERT.doorLabel}~`} />
              <TicketCell label="장소" value={CONCERT.venue} />
            </div>
          </div>
          <p className="mx-7 mt-5 text-center text-[12.5px] leading-[1.7] text-white/64">
            {paid ? (
              <>
                입장 시 이 QR을 티켓 부스 스태프에게 보여주세요.
                <br />
                화면 밝기를 높이면 더 빨리 인식돼요.
              </>
            ) : (
              '입금 확인 후 이 화면에서 QR을 확인할 수 있어요. 카카오톡으로 문의해 주세요.'
            )}
          </p>
        </>
      )}
    </div>
  );
}

function TicketCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-[#0b0a0e]/62">{label}</span>
      <p className="mt-[3px] text-[13.5px] font-extrabold">{value}</p>
    </div>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-7 mt-24 text-center">
      <p className="text-lg font-extrabold">{title}</p>
      {body && <p className="mt-2 text-[13px] leading-[1.7] text-white/64">{body}</p>}
    </div>
  );
}
