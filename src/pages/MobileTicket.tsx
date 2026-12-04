import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ApiError, getTicket, type TicketResponse } from '../api/concert';
import Snow from '../components/Snow';
import { CONCERT, STAFF_QR_BASE, shortDateLabel } from '../lib/concert';

const POSTER_SRC = '/images/poster/poster-front.jpg';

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
    <div className="relative mx-auto min-h-screen w-full max-w-[430px] overflow-hidden bg-[#e6eff5] pb-12 text-[#1d3a52] [perspective:900px]">
      {/* 설야 포스터를 흐리게 깐 배경 + 눈 */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-cover bg-center opacity-[0.22] blur-[2px]"
        style={{ backgroundImage: `url(${POSTER_SRC})` }}
      />
      <Snow />

      <div className="relative h-9" />
      {error === 'notfound' ? (
        <Message title="유효하지 않은 티켓이에요" body="링크가 잘못되었거나 취소된 예매예요. 카카오톡으로 문의해 주세요." />
      ) : !ticket ? (
        <Message title={error === 'network' ? '서버에 연결할 수 없어요' : '티켓을 불러오는 중…'} body={error === 'network' ? '네트워크 상태를 확인하고 다시 열어주세요.' : ''} />
      ) : (
        <>
          <div className="tk-card relative mx-7 overflow-hidden rounded-[22px] bg-[#fbfdfe] shadow-[0_24px_60px_rgba(47,111,156,.22)]">
            <span
              aria-hidden="true"
              className="tk-shine pointer-events-none absolute bottom-0 left-0 top-0 z-[3] w-[45%] bg-[linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.75),rgba(255,255,255,0))]"
            />
            {/* 포스터 헤더 */}
            <div className="relative h-[200px] overflow-hidden">
              <img src={POSTER_SRC} alt="" className="absolute inset-0 h-full w-full object-cover [object-position:center_32%]" />
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(251,253,254,0)_45%,rgba(251,253,254,.92)_88%,#fbfdfe_100%)]" />
              <div className="absolute inset-x-4 top-3 flex justify-between text-[10.5px] font-semibold tracking-[0.04em] text-[#2f6f9c]">
                <span>12.20. SUN</span>
                <span>17:00</span>
                <span>플렉스라운지</span>
              </div>
              <div className="absolute inset-x-5 bottom-2.5">
                <span className="text-[11.5px] font-semibold tracking-[0.04em] text-[#2f6f9c]">2026-2 들불 겨울 정기공연</span>
                <h1 className="mb-0 mt-0.5 font-['Noto_Serif_KR',serif] text-[30px] font-bold tracking-[0.12em] text-[#1d3a52]">
                  {CONCERT.title}
                </h1>
              </div>
            </div>

            {/* QR + 이름 */}
            <div className="tk-qr flex flex-col items-center gap-3 px-[22px] pb-[18px] pt-3.5">
              {paid ? (
                <div
                  role="img"
                  aria-label="입장 QR 코드"
                  className="box-border h-[164px] w-[164px] rounded-xl border border-[#2f6f9c]/18 bg-white p-2.5"
                >
                  <QRCodeSVG value={`${STAFF_QR_BASE}/${ticketToken}`} size={142} fgColor="#1d3a52" bgColor="#ffffff" level="M" />
                </div>
              ) : (
                // 입금 확인 전에는 QR 대신 안내를 보여줌
                <div className="box-border flex h-[164px] w-[164px] flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#2f6f9c]/30 bg-white text-center">
                  <b className="text-base text-[#2f6f9c]">입금 확인 전</b>
                  <span className="text-[12px] leading-[1.5] text-[#1d3a52]/65">
                    입금이 확인되면
                    <br />
                    QR이 나타나요
                  </span>
                </div>
              )}
              <div className="text-center">
                <b className="text-lg text-[#1d3a52]">{ticket.name}님</b>
                <p className="mt-1 text-[13px] text-[#1d3a52]/72">{ticket.ticketCount}매</p>
              </div>
            </div>

            {/* 절취선 + 양옆 홈 */}
            <div className="relative mx-4 h-0 border-t-2 border-dashed border-[#2f6f9c]/25">
              <span className="absolute -left-[30px] -top-[13px] h-6 w-6 rounded-full bg-[#e6eff5]" />
              <span className="absolute -right-[30px] -top-[13px] h-6 w-6 rounded-full bg-[#e6eff5]" />
            </div>

            <div className="tk-info grid grid-cols-3 px-[22px] pb-5 pt-4 text-xs">
              <TicketCell label="날짜" value={shortDateLabel(ticket.concert.performedAt)} />
              <TicketCell label="입장" value={CONCERT.doorLabel} />
              <TicketCell label="장소" value={CONCERT.venue} />
            </div>
          </div>
          <p className="tk-info relative mx-7 mt-5 text-center text-[12.5px] leading-[1.7] text-[#1d3a52]/75">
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
      <span className="text-[#1d3a52]/62">{label}</span>
      <p className="mt-[3px] text-[13.5px] font-extrabold text-[#1d3a52]">{value}</p>
    </div>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="relative mx-7 mt-24 text-center">
      <p className="text-lg font-extrabold">{title}</p>
      {body && <p className="mt-2 text-[13px] leading-[1.7] text-[#1d3a52]/70">{body}</p>}
    </div>
  );
}
