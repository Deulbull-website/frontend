import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, askChatbot } from '../api/concert';
import { KAKAO_URL } from '../lib/concert';
import { KakaoIcon } from './Ticket';

// CONTACT › 들불 챗봇 — 시안(챗봇 채팅방)대로: 검정 바탕 · 크림색 내 말풍선 · 불씨색 보내기 버튼.
// 질문은 POST /api/chatbot 으로 보내고, 답변(answer)과 선택적으로 오는 배치도 이미지(images)를 말풍선에 보여줌.
// 대화 내용은 이 화면을 열어둔 동안만 화면에 있음(저장하지 않음)
const QUICK_QUESTIONS = [
  '입금을 했는데 문자를 못 받았어요',
  '환불 가능한가요?',
  '지금 무슨 곡 공연중인가요?',
  '00이는 어떤 곡을 공연하나요?',
  '공연장 화장실이 어디있나요?',
  '공연 주의사항이 있나요?',
];
// 이름을 넣어야 하는 예시 질문 — 누르면 바로 보내지 않고, 입력창에 "는 어떤 곡을 공연하나요?"만 채워서 앞에 이름을 쓰게 함
const NAME_QUESTION = '00이는 어떤 곡을 공연하나요?';
const NAME_QUESTION_FILL = '는 어떤 곡을 공연하나요?';
const CHIP_QUESTIONS = QUICK_QUESTIONS.slice(2, 3).concat(QUICK_QUESTIONS.slice(4));
const MAX_LEN = 200;
// 팀 정보 보기 등으로 다른 화면에 갔다가 돌아와도 대화가 남도록 이 탭이 열려 있는 동안만 sessionStorage에 저장 (탭을 닫으면 사라짐)
const STORE_KEY = 'deulbull-chatbot-msgs';
function loadMsgs(): Msg[] {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Msg[]) : [];
  } catch {
    return [];
  }
}

interface Msg {
  id: number;
  from: 'me' | 'bot';
  text: string;
  time: string;
  images?: { url: string; alt: string }[];
  links?: { label: string; path: string }[];
  inquiry?: boolean; // 1:1 문의 안내 답변이면 카카오톡 카드도 같이 보여줌
}

// 저장된 이전 대화의 id와 겹치지 않게 시각 기반으로 만든 id
let idSeq = 0;
function nextId() {
  idSeq = (idSeq + 1) % 100;
  return Date.now() * 100 + idSeq;
}

function nowLabel() {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 답변 안의 주소(https://…)는 눌러서 열 수 있게 링크로 바꿈
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all text-[#ff9a8f] underline">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export default function Chatbot() {
  const [msgs, setMsgs] = useState<Msg[]>(loadMsgs);
  const [text, setText] = useState('');
  const [waiting, setWaiting] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const started = msgs.length > 0;

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(msgs));
    } catch {
      // 저장이 막힌 환경이면 저장 없이 그대로 동작
    }
  }, [msgs]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, waiting]);

  const send = async (raw: string) => {
    const q = raw.trim().slice(0, MAX_LEN);
    if (!q || waiting) return; // 답변을 기다리는 중에는 중복 전송 막기
    const mine: Msg = { id: nextId(), from: 'me', text: q, time: nowLabel() };
    setMsgs((m) => [...m, mine]);
    setText('');
    setWaiting(true);
    try {
      const r = await askChatbot(q);
      setMsgs((m) => [
        ...m,
        { id: nextId(), from: 'bot', text: r.answer, time: nowLabel(), images: r.images, links: r.links, inquiry: r.answerType === 'INQUIRY' },
      ]);
    } catch (e) {
      // 서버가 알려준 이유(message)를 그대로 보여줌 (예: 너무 빨리 보냈어요 / 오늘 한도를 모두 사용했어요)
      const reason = e instanceof ApiError && e.message ? e.message : '답변을 가져오지 못했어요. 잠시 후 다시 시도해 주세요.';
      setMsgs((m) => [...m, { id: nextId(), from: 'bot', text: reason, time: nowLabel() }]);
    } finally {
      setWaiting(false);
    }
  };

  // 빠른 질문 버튼: 이름 예시 질문은 입력창에 채워 두고 커서를 맨 앞에 놓음(이름을 직접 쓰도록), 나머지는 바로 전송
  const pickQuick = (q: string) => {
    if (q !== NAME_QUESTION) {
      void send(q);
      return;
    }
    setText(NAME_QUESTION_FILL);
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(0, 0);
    }, 0);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(text);
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-[#0b0a0e] text-white">
      {/* 상단: 뒤로 · 프로필 · 이름 */}
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-white/8 bg-[#0b0a0e] px-4 pb-3 pt-4">
        <Link to="/contact" aria-label="뒤로">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </Link>
        <img src="/images/logo.png" alt="" className="h-10 w-10 rounded-full border border-white/12 bg-black object-cover" />
        <div className="flex-1">
          <b className="block text-base">들불 챗봇</b>
          <span className="flex items-center gap-[5px] text-xs text-white/64">
            <i className="h-1.5 w-1.5 rounded-full bg-[#5fd38d]" />
            바로 답변해요
          </span>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3 px-4 pb-[120px] pt-4">
        <span className="inline-flex h-6 items-center self-center rounded-xl bg-white/6 px-3 text-[11.5px] text-white/60">오늘</span>

        <BotBubble time={nowLabel0}>
          안녕하세요, <b className="text-white">들불 챗봇</b>이에요!
          <br />
          설야 공연에 대해 궁금한 걸 물어보세요. 아래에서 골라도 돼요.
        </BotBubble>

        {!started && (
          <>
            <div className="ml-[38px] grid grid-cols-2 gap-2">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => pickQuick(q)}
                  className="flex min-h-14 items-center rounded-[14px] border border-white/10 bg-[#16151b] px-3.5 py-2.5 text-left text-[13px] font-semibold leading-[1.45]"
                >
                  {q}
                </button>
              ))}
            </div>
            <KakaoCard className="ml-[38px]" text="예매 변경·환불은" />
          </>
        )}

        {msgs.map((m) =>
          m.from === 'me' ? (
            <div key={m.id} className="flex justify-end gap-1.5">
              <span className="self-end text-[10.5px] text-white/50">{m.time}</span>
              <div className="max-w-[250px] whitespace-pre-line break-words rounded-[18px_6px_18px_18px] bg-[#f2efe8] px-3.5 py-[11px] text-sm font-medium leading-[1.6] text-[#0b0a0e]">
                {m.text}
              </div>
            </div>
          ) : (
            <BotBubble key={m.id} time={m.time}>
              <div className="flex flex-col gap-2.5">
                <span className="whitespace-pre-line break-words">
                  <Linkified text={m.text} />
                </span>
                {m.images?.map((img) => (
                  <img key={img.url} src={img.url} alt={img.alt} loading="lazy" className="w-full rounded-xl border border-white/8 bg-[#0b0a0e]" />
                ))}
                {m.links && m.links.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {m.links.map((l) => (
                      <TeamLinkButton key={l.path} label={l.label} path={l.path} />
                    ))}
                  </div>
                )}
                {m.inquiry && <KakaoCard text="문의사항은" />}
              </div>
            </BotBubble>
          ),
        )}

        {waiting && (
          <div className="flex items-center gap-2">
            <Avatar />
            <div className="flex gap-1 rounded-[6px_18px_18px_18px] bg-[#1d1c23] px-4 py-3.5" aria-label="입력 중">
              {[0, 0.2, 0.4].map((d) => (
                <i key={d} className="h-1.5 w-1.5 rounded-full bg-white/60" style={{ animation: `typing 1.2s ${d}s infinite` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* 하단 고정: (대화 중이면) 자주 묻는 질문 칩 + 입력창 + 보내기 */}
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] border-t border-white/8 bg-[#0b0a0e] px-3.5 pb-[30px] pt-2.5">
        {started && (
          <div className="mb-2.5 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CHIP_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void send(q)}
                className="h-8 flex-none rounded-2xl border border-white/18 px-[13px] text-[12.5px] font-semibold"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={onSubmit} className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_LEN}
            aria-label="챗봇에게 보낼 메시지"
            placeholder="궁금한 걸 입력해 주세요"
            className="h-11 min-w-0 flex-1 rounded-[22px] border border-white/12 bg-white/6 px-[18px] text-[15px] text-white outline-none placeholder:text-white/40 focus:border-white/35"
          />
          <button
            type="submit"
            aria-label="보내기"
            disabled={waiting || !text.trim()}
            className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[#e2564a] text-white disabled:opacity-40"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
}

// 첫 인사 말풍선 시간은 화면을 연 시각으로 고정
const nowLabel0 = nowLabel();

function Avatar() {
  return <img src="/images/logo.png" alt="" className="h-[30px] w-[30px] flex-none rounded-full border border-white/12 bg-black object-cover" />;
}

function BotBubble({ children, time }: { children: React.ReactNode; time: string }) {
  return (
    <div className="flex items-start gap-2">
      <Avatar />
      <div className="flex max-w-[280px] gap-1.5">
        <div className="min-w-0 rounded-[6px_18px_18px_18px] bg-[#1d1c23] px-3.5 py-[11px] text-sm leading-[1.6] text-white/92">{children}</div>
        <span className="flex-none self-end text-[10.5px] text-white/50">{time}</span>
      </div>
    </div>
  );
}

function TeamLinkButton({ label, path }: { label: string; path: string }) {
  return (
    <Link
      to={path}
      state={{ from: 'chatbot' }}
      className="flex items-center gap-2.5 rounded-[12px] border border-white/12 bg-white/6 px-3 py-2.5 active:bg-white/12"
    >
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[13px] font-extrabold text-white">{label}</b>
        <span className="text-[11.5px] text-white/60">팀 정보 보기</span>
      </span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.6)" strokeWidth="2" aria-hidden="true">
        <path d="m9 5 7 7-7 7" />
      </svg>
    </Link>
  );
}

function KakaoCard({ text, className = '' }: { text: string; className?: string }) {
  return (
    <a
      href={KAKAO_URL}
      target="_blank"
      rel="noreferrer"
      className={`flex items-center gap-2.5 rounded-[14px] border border-[#FEE500]/25 bg-[#FEE500]/8 px-3.5 py-3 ${className}`}
    >
      <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-[7px] bg-[#FEE500] text-[#191919]">
        <KakaoIcon size={15} />
      </span>
      <span className="flex-1 text-[12.5px] leading-[1.5] text-white/86">
        {text} <b className="text-white">카카오톡 오픈채팅</b>으로 문의해 주세요
      </span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.6)" strokeWidth="2" aria-hidden="true">
        <path d="m9 5 7 7-7 7" />
      </svg>
    </a>
  );
}
