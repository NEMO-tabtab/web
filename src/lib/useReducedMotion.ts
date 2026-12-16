import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
    const query = window.matchMedia(QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

const read = () => window.matchMedia(QUERY).matches;
/** 서버에서 그릴 때와 첫 그리기에서는 움직임 줄이기를 모르는 것으로 둔다 */
const unread = () => false;

/** 기기의 '움직임 줄이기' 설정. 켜져 있으면 스프링과 늘어남 없이 바로 붙는다(#484) */
export function useReducedMotion(): boolean {
    return useSyncExternalStore(subscribe, read, unread);
}
