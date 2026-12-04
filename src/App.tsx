import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Route, Routes, useLocation, type Location } from 'react-router-dom';
import Home from './pages/Home';
import About from './pages/About';
import Gallery from './pages/Gallery';
import Contact from './pages/Contact';
import Apply from './pages/Apply';
import ApplyForm from './pages/ApplyForm';
// import ComingSoon from './pages/ComingSoon'; // 실제 화면이 생겨서 더 이상 라우트에 쓰지 않음 (파일은 남겨둠)
import Ticket from './pages/Ticket';
import TicketBook from './pages/TicketBook';
import MobileTicket from './pages/MobileTicket';
import Setlist from './pages/Setlist';
import SongDetail from './pages/SongDetail';
import Nav from './components/Nav';
import Chatbot from './pages/Chatbot';
import StaffLogin from './pages/StaffLogin';
import StaffTicket from './pages/StaffTicket';
import { heroHeight, scrollToAbout } from './lib/scroll';

// 메뉴 이동(Link) 시 이전 페이지에서 스크롤했던 위치가 그대로 남아있지 않도록,
// 경로가 바뀔 때마다 화면 맨 위로 스크롤합니다.
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

// 상단 메뉴 순서 (HOME → TICKET → SETLIST → CONTACT). 오른쪽 메뉴로 가면 새 화면이 오른쪽에서, 왼쪽 메뉴로 가면 왼쪽에서 들어옴
const MENU_ORDER = ['', 'about', 'ticket', 'setlist', 'contact'];
function menuIndex(pathname: string) {
  const i = MENU_ORDER.indexOf(pathname.split('/')[1] ?? '');
  return i < 0 ? MENU_ORDER.length : i;
}

// 경로가 바뀔 때 책장을 넘기듯 옆으로 넘어가는 전환 효과.
// 이동하는 동안 이전 화면과 새 화면을 같이 그려서, 이전 화면은 한쪽으로 밀려 나가고 새 화면이 그 자리로 들어옴.
// 두 화면을 화면 크기(고정)로 잠깐 감싸기 때문에 하단 바도 페이지와 함께 넘어가고, 상단 메뉴바만 제자리에 남음. 처음 열 때는 효과 없음
const SLIDE_MS = 350;
function PageTransition() {
  const location = useLocation();
  const [prevLoc, setPrevLoc] = useState<Location>(location);
  const [trans, setTrans] = useState<{
    from: Location;
    dir: 'right' | 'left';
    scrollY: number;
    toAbout: boolean;
    aboutOffset: number;
  } | null>(null);
  // 전환이 끝난 직후 본문(About) 위치로 스크롤해야 하는지 (HOME 메뉴로 홈에 들어온 경우)
  const scrollAfterRef = useRef(false);
  if (prevLoc.pathname !== location.pathname) {
    setTrans({
      from: prevLoc,
      dir: menuIndex(location.pathname) >= menuIndex(prevLoc.pathname) ? 'right' : 'left',
      scrollY: window.scrollY, // 이전 화면이 스크롤돼 있던 위치 (넘어가는 동안 그대로 보이게)
      toAbout: location.pathname === '/' && (location.state as { toAbout?: boolean } | null)?.toAbout === true,
      aboutOffset: heroHeight(),
    });
    setPrevLoc(location);
  }

  useEffect(() => {
    if (!trans) return;
    const t = window.setTimeout(() => {
      scrollAfterRef.current = trans.toAbout;
      setTrans(null);
    }, SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [trans]);

  // 전환이 끝나 화면이 원래 흐름으로 돌아온 직후(화면에 그려지기 전에) 본문 위치로 이동
  useLayoutEffect(() => {
    if (!trans && scrollAfterRef.current) {
      scrollAfterRef.current = false;
      scrollToAbout('auto');
    }
  }, [trans]);

  // Tailwind 가 클래스 이름을 찾을 수 있도록 문자열을 통째로 적어 둠
  const inClass = !trans
    ? undefined
    : trans.dir === 'right'
      ? 'fixed inset-0 z-[60] overflow-hidden [clip-path:inset(102px_0_0_0)] animate-[page-in-right_350ms_cubic-bezier(0.32,0.72,0,1)_both]'
      : 'fixed inset-0 z-[60] overflow-hidden [clip-path:inset(102px_0_0_0)] animate-[page-in-left_350ms_cubic-bezier(0.32,0.72,0,1)_both]';
  const outClass = !trans
    ? ''
    : trans.dir === 'right'
      ? 'pointer-events-none fixed inset-0 z-[59] overflow-hidden [clip-path:inset(102px_0_0_0)] animate-[page-out-left_350ms_cubic-bezier(0.32,0.72,0,1)_both]'
      : 'pointer-events-none fixed inset-0 z-[59] overflow-hidden [clip-path:inset(102px_0_0_0)] animate-[page-out-right_350ms_cubic-bezier(0.32,0.72,0,1)_both]';

  return (
    <>
      {/* 넘어가는 동안 상단 메뉴바(약 102px)는 움직이지 않고 제자리에 고정 — 두 화면의 자기 메뉴바는 clip-path 로 가리고 이 메뉴바만 보여줌 */}
      {trans && (
        <div className="fixed inset-x-0 top-0 z-[70] mx-auto w-full max-w-[430px] bg-[#0a0a0c]">
          <Nav />
        </div>
      )}
      {trans && (
        <div className={outClass} aria-hidden="true">
          <div style={{ marginTop: -trans.scrollY }}>
            <AppRoutes location={trans.from} />
          </div>
        </div>
      )}
      <div className={inClass}>
        {/* HOME 메뉴로 들어올 때는 넘어가는 동안에도 히어로가 아니라 본문 시작 위치가 보이게 위로 당겨 둠 */}
        <div style={trans?.toAbout ? { marginTop: -trans.aboutOffset } : undefined}>
          <AppRoutes />
        </div>
      </div>
    </>
  );
}

function AppRoutes({ location }: { location?: Location }) {
  return (
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/apply" element={<Apply />} />
        <Route path="/apply/form" element={<ApplyForm />} />
        {/* [임시] TICKET/SETLIST 화면이 만들어지기 전의 "준비 중" 화면 — 이제 아래 실제 화면으로 교체됨
        <Route path="/ticket" element={<ComingSoon title="TICKET" />} />
        <Route path="/setlist" element={<ComingSoon title="SETLIST" />} />
        */}

        {/* 공연 버전 — TICKET: 공연 정보 → 예매(2단계) / 문자로 받는 QR 티켓 */}
        <Route path="/ticket" element={<Ticket />} />
        <Route path="/ticket/book" element={<TicketBook />} />
        <Route path="/t/:ticketToken" element={<MobileTicket />} />
        <Route path="/chatbot" element={<Chatbot />} />
        <Route path="/staff/login" element={<StaffLogin />} />
        <Route path="/staff/tickets/:ticketToken" element={<StaffTicket />} />
        {/* 공연 버전 — SETLIST: 타임테이블 → 곡 상세(멤버 소개) */}
        <Route path="/setlist" element={<Setlist />} />
        <Route path="/setlist/:songId" element={<SongDetail />} />
      </Routes>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <PageTransition />
    </>
  );
}
