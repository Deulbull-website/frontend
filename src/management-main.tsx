import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AdminConcert from './pages/AdminConcert';
import StaffTicket from './pages/StaffTicket';
import TeamEdit from './pages/TeamEdit';
import './index.css';
import './pages/admin.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/admin/:section?" element={<AdminConcert />} />
        <Route path="/staff/tickets/:ticketToken" element={<StaffTicket />} />
        <Route path="/team-edit/:editToken" element={<TeamEdit />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
