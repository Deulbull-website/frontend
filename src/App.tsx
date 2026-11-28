import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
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

// 메뉴 이동(Link) 시 이전 페이지에서 스크롤했던 위치가 그대로 남아있지 않도록,
// 경로가 바뀔 때마다 화면 맨 위로 스크롤합니다.
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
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
        {/* 공연 버전 — SETLIST: 타임테이블 → 곡 상세(멤버 소개) */}
        <Route path="/setlist" element={<Setlist />} />
        <Route path="/setlist/:songId" element={<SongDetail />} />
      </Routes>
    </>
  );
}
