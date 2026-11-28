import { useCallback, useRef, type UIEvent } from 'react';

// 가로 스크롤 목록의 맨 왼쪽/맨 오른쪽 끝에 닿았을 때 한 번 "툭" 튕기는 애니메이션을 켜줌.
// 목록(스크롤 영역)의 onScroll 에 넘겨서 쓰고, 실제 움직임은 index.css 의 [data-edge] 규칙이 담당함.
export function useEdgeBounce() {
  const last = useRef<'start' | 'end' | null>(null);
  return useCallback((e: UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 1) return;
    const edge = el.scrollLeft >= max - 1 ? 'end' : el.scrollLeft <= 0 ? 'start' : null;
    if (edge && edge !== last.current) {
      el.dataset.edge = edge;
      window.setTimeout(() => {
        if (el.dataset.edge === edge) delete el.dataset.edge;
      }, 600);
    }
    last.current = edge;
  }, []);
}
