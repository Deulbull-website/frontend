import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { scrollToAbout } from '../lib/scroll';

// const CONTACT_URL = 'https://open.kakao.com/o/sAIy1UKi'; // 카카오톡 링크는 이제 lib/concert.ts의 KAKAO_URL을 /contact 화면에서 사용

// [기존 — 신입부원 모집 버전] 공연 버전 적용으로 주석 처리 (/apply, /gallery 라우트 자체는 그대로 살아있음)
// const links = [
//   { to: '/', label: 'HOME' },
//   { to: '/apply', label: 'APPLY' },
//   { to: '/gallery', label: 'GALLERY' },
// ];

// 공연 버전 메뉴
const links = [
  { to: '/', label: 'HOME' },
  { to: '/ticket', label: 'TICKET' },
  { to: '/setlist', label: 'SETLIST' },
  { to: '/contact', label: 'CONTACT' },
];

export default function Nav() {
  // About 컨테이너에 overflow-hidden(둥근 모서리 클리핑)이 걸려 있어서
  // CSS position:sticky가 브라우저 뷰포트 기준으로 동작하지 않는 문제가 있음.
  // 그래서 센티널(sentinel)을 관찰해 직접 pinned 상태를 계산하고,
  // pinned일 때만 position:fixed로 전환해 크롬 주소창처럼 화면 상단에 계속 붙어있게 함.
  const { pathname } = useLocation();
  const [pinned, setPinned] = useState(false);
  const [barHeight, setBarHeight] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (barRef.current) setBarHeight(barRef.current.offsetHeight);
  }, []);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setPinned(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div ref={sentinelRef} className="h-0 w-full" />
      {pinned && <div style={{ height: barHeight }} />}
      <div
        ref={barRef}
        className={`z-50 flex flex-col items-center bg-[rgba(8,8,10,0.88)] pt-3.5 backdrop-blur-md ${
          pinned ? 'fixed inset-x-0 top-0 mx-auto w-full max-w-[430px]' : 'relative w-full'
        }`}
      >
        {/* DEULBULL 로고를 누르면 맨 위 히어로 화면으로 (이미 홈이면 부드럽게 맨 위로 스크롤) */}
        <Link
          to="/"
          aria-label="홈 첫 화면으로"
          onClick={(e) => {
            if (pathname === '/') {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="mb-3 block font-['Bebas_Neue',_Impact,_sans-serif] text-[34px] leading-[28px] tracking-[0.22em] text-white"
        >
          DEULBULL
        </Link>
        <div className="h-px w-full max-w-[430px] bg-white/10" />
        <nav className="flex w-full max-w-[430px] justify-center gap-[28px] py-3">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              // HOME 은 히어로가 아니라 메뉴바가 맨 위에 오는 본문 시작 위치로 이동 (이미 홈이면 그 자리로 부드럽게 스크롤)
              state={link.to === '/' ? { toAbout: true } : undefined}
              onClick={(e) => {
                if (link.to === '/' && pathname === '/') {
                  e.preventDefault();
                  scrollToAbout('smooth');
                }
              }}
              className={({ isActive }) =>
                `relative text-[15px] font-semibold ${
                  isActive ? 'text-white' : 'text-white/62 font-medium'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {link.label}
                  {isActive && (
                    <span className="absolute -bottom-[7px] left-0 right-0 h-0.5 bg-white" />
                  )}
                </>
              )}
            </NavLink>
          ))}
          {/* [기존] CONTACT가 카카오톡으로 바로 연결되던 링크 — 이제 /contact 화면(카카오톡 문의 카드 포함)으로 이동
          <a
            href={CONTACT_URL}
            target="_blank"
            rel="noreferrer"
            className="relative text-[13px] font-medium text-white/62"
          >
            CONTACT
          </a>
          */}
        </nav>
      </div>
    </>
  );
}
