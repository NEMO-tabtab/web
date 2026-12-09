/*
 * "방금 탈퇴를 마쳤어요" 안내 — 탈퇴하면 로그인 상태가 바로 지워져 탈퇴 창이 사라지므로,
 * 끝났다는 말을 화면 어디서든 이어서 보여 줄 수 있게 이 기기의 메모리에만 적어 둔다.
 * 저장하지 않는다. 앱을 다시 열면 사라진다.
 */

let shown = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function readLeaveNotice(): boolean {
    return shown;
}

export function showLeaveNotice(): void {
    shown = true;
    notify();
}

export function dismissLeaveNotice(): void {
    if (!shown) return;
    shown = false;
    notify();
}

export function subscribeLeaveNotice(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
