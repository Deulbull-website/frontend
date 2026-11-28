import Nav from '../components/Nav';
import AshBackground from '../components/AshBackground';

// TICKET / SETLIST 화면이 만들어지기 전까지 쓰는 임시 "준비 중" 화면.
// 실제 화면이 나오면 App.tsx의 해당 라우트만 교체하면 됨
export default function ComingSoon({ title }: { title: string }) {
  return (
    <div className="relative isolate mx-auto min-h-screen w-full max-w-[430px] overflow-hidden bg-[#0a0a0c] text-white">
      <AshBackground />
      <Nav />
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="font-['Bebas_Neue',_Impact,_sans-serif] text-[44px] tracking-[0.1em]">{title}</p>
        <p className="text-sm font-light tracking-[0.1em] text-white/60">곧 공개됩니다. 조금만 기다려 주세요!</p>
      </div>
    </div>
  );
}
