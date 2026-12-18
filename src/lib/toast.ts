/*
 * 화면이 바뀌어도 보이는 짧은 알림(#387에서 이어짐). 누른 것이 되었다는 반응이 필요한데 화면에는 아무 변화가 없는 때에 쓴다 —
 * 예: 물건을 지우면 곧바로 목록으로 넘어가서 지워졌는지 알기 어렵다.
 * 그리는 것은 루트 레이아웃의 `Toaster` 한 곳이고, 부르는 쪽은 `showToast` 만 안다.
 */

export const TOAST_EVENT = "nemo:toast";

/** 알림이 화면에 머무는 가장 짧은 시간(ms) */
export const TOAST_MS = 1800;
/** 가장 긴 시간(ms). 이보다 오래 읽어야 하는 말은 알림이 아니라 화면 안의 글로 쓴다 */
export const TOAST_MAX_MS = 6000;

/**
 * 알림이 머무는 시간 — 글이 길수록 오래 둔다. 알아채는 데 1초, 그 뒤 한 글자에 110ms 로 잡는다.
 * "지웠어요" 같은 짧은 말은 전과 같이 1.8초이고, 실패를 알리는 문장 하나(20자쯤)는 3초 남짓이다(#99).
 */
export function toastDuration(message: string): number {
    return Math.min(TOAST_MAX_MS, Math.max(TOAST_MS, 1000 + message.length * 110));
}

export function showToast(message: string): void {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent<string>(TOAST_EVENT, { detail: message }));
}
