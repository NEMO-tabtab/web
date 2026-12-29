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

/** 기기의 '움직임 줄이기' 설정. 켜져 있으면 움직임을 돌리지 않고 짧은 표시만 보인다 */
export function useSystemReducedMotion(): boolean {
    return useSyncExternalStore(subscribe, read, unread);
}
