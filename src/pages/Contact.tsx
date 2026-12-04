import { Link } from 'react-router-dom';
import Nav from '../components/Nav';
import { KakaoIcon } from './Ticket';
import { KAKAO_URL } from '../lib/concert';

// CONTACT 탭 — 시안대로 "들불 챗봇" 카드와 "카카오톡 오픈채팅" 카드 2개.
// 들불 챗봇 카드를 누르면 챗봇 채팅방(/chatbot)으로 이동.
export default function Contact() {
  return (
    <div className="relative mx-auto min-h-screen w-full max-w-[430px] bg-[#0b0a0e] pb-12 text-white">
      <Nav />

      <div className="px-5 pt-5">
        <h1 className="m-0 text-xl font-black">Contact</h1>
        <p className="mt-1.5 text-sm text-white/64">궁금한 건 여기로 물어보세요!</p>
      </div>

      <div className="flex flex-col gap-3 px-5 pt-[26px]">
        {/* 들불 챗봇 — 누르면 채팅방으로 */}
        <Link
          to="/chatbot"
          className="grid grid-cols-[78px_minmax(0,1fr)_20px] items-center gap-3.5 rounded-[18px] border border-white/8 bg-[#16151b] px-4 py-[18px]">
          <img
            src="/images/logo.png"
            alt=""
            className="box-border h-[78px] w-[78px] rounded-[16px] border border-white/10 bg-black object-cover"
          />
          <span>
            <b className="block text-base">들불 챗봇</b>
            <span className="mt-[3px] block text-[12.5px] text-white/64">공연장·곡·팀 정보 등 간단한 질문</span>
            <span className="mt-1.5 inline-flex h-[22px] items-center rounded-[11px] bg-[#e2564a]/18 px-2 text-[11px] font-bold text-[#ff9a8f]">
              24시간 · 즉시 응답
            </span>
          </span>
          <Chevron />
        </Link>

        {/* 카카오톡 오픈채팅 (기존에 쓰던 문의 링크 그대로) */}
        <a
          href={KAKAO_URL}
          target="_blank"
          rel="noreferrer"
          className="grid grid-cols-[78px_minmax(0,1fr)_20px] items-center gap-3.5 rounded-[18px] border border-white/8 bg-[#16151b] px-4 py-[18px]"
        >
          <span className="grid h-[78px] w-[78px] place-items-center rounded-[16px] bg-[#FEE500] text-[#191919]">
            <KakaoIcon size={40} />
          </span>
          <span>
            <b className="block text-base">카카오톡 오픈채팅</b>
            <span className="mt-[3px] block text-[12.5px] text-white/64">예매·환불 등 운영진에게 1:1 문의</span>
            <span className="mt-1.5 inline-flex h-[22px] items-center rounded-[11px] bg-white/10 px-2 text-[11px] font-bold text-white/85">
              보통 하루 안에 답변
            </span>
          </span>
          <Chevron />
        </a>
      </div>
    </div>
  );
}

function Chevron() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.6)" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}

/* [기존 — 임시 문의 페이지] 시안의 CONTACT 화면으로 교체하면서 주석 처리
const INSTAGRAM_URL = 'https://www.instagram.com/hs_deulbull/';
const YOUTUBE_URL = 'https://www.youtube.com/@hs_Deulbull';

export default function Contact() {
  return (
    <div className="relative mx-auto min-h-screen w-full max-w-[430px] overflow-hidden bg-[#0a0a0c] text-white">
      <AshBackground />
      <Nav />
      <div className="px-6 pt-16">
        <p className="font-['Bebas_Neue',_Impact,_sans-serif] text-[26px] tracking-[0.1em] text-white">CONTACT</p>
      </div>
      <div className="flex flex-col gap-2 px-6 pt-8">
        <h2 className="text-2xl font-black text-white">문의하기</h2>
        <p className="text-sm leading-[1.7] text-white/70">
          문의 페이지는 준비 중입니다. 그전까지는 아래 채널로 편하게 연락해주세요.
        </p>
      </div>
      <div className="mt-8 flex flex-col gap-3 px-6">
        <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-2xl bg-white/10 px-5 py-4 text-sm font-bold text-white">
          인스타그램 DM 보내기<span className="text-white/50">@hs_deulbull</span>
        </a>
        <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-2xl bg-white/10 px-5 py-4 text-sm font-bold text-white">
          유튜브 채널 보기<span className="text-white/50">@hs_Deulbull</span>
        </a>
      </div>
    </div>
  );
}
*/
