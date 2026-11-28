// 홈 화면에서 히어로(첫 화면)를 건너뛰고, 상단 메뉴바가 맨 위에 오는 본문(About) 시작 위치로 이동.
// HOME 메뉴를 눌렀을 때 쓰임 — 히어로 길이와 상관없이 [data-snap-section] 두 번째(About 첫 섹션)로 맞춤
export function scrollToAbout(behavior: ScrollBehavior = 'auto') {
  const sections = document.querySelectorAll<HTMLElement>('[data-snap-section]');
  sections[1]?.scrollIntoView({ behavior, block: 'start' });
}

// 홈 히어로 높이(h-[100dvh] max-h-[932px])와 같은 값 — 페이지 전환 중 새 홈 화면을 About 위치로 보여줄 때 사용
export function heroHeight() {
  return Math.min(window.innerHeight, 932);
}
