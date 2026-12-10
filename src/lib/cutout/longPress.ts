/*
 * '꾹 누르기'를 알아본다(#462). 화면과 떼어 두어 테스트로 확인한다.
 * 누른 채 HOLD_MS 가 지나면 꾹 누른 것이고, 그 전에 떼면 짧게 누른 것, 많이 움직이면 스크롤하려던 것이다.
 */

/** 이만큼 누르고 있으면 꾹 누른 것으로 친다(ms). 안드로이드의 길게 누르기 메뉴(약 500ms)보다 조금 먼저 */
export const HOLD_MS = 450;
/** 누른 채 이만큼(화면 px)보다 많이 움직이면 누른 것이 아니라 스크롤하려던 것이다 */
export const HOLD_SLOP = 10;

/** 누르기가 끝난 까닭. "held" 는 꾹 누른 뒤에 뗀 것 */
export type PressEnd = "held" | "tap" | "moved" | "cancelled";

export interface PressHandlers {
    /** 누르기 시작 — 누르고 있다는 표시를 띄운다 */
    onStart: () => void;
    /** 그대로 HOLD_MS 동안 누르고 있었다 */
    onHold: () => void;
    onEnd: (reason: PressEnd) => void;
}

interface Press {
    id: number;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout>;
    held: boolean;
}

export function createLongPress(handlers: PressHandlers, holdMs = HOLD_MS, slop = HOLD_SLOP) {
    let press: Press | null = null;

    const end = (reason: PressEnd) => {
        if (!press) return;
        clearTimeout(press.timer);
        press = null;
        handlers.onEnd(reason);
    };

    return {
        /** 손가락이 닿았다. 좌표는 화면 px */
        down(id: number, x: number, y: number) {
            // 두 번째 손가락(두 손가락 확대)이 닿으면 누르기를 그만둔다
            if (press) return end("cancelled");
            const next: Press = {
                id,
                x,
                y,
                held: false,
                timer: setTimeout(() => {
                    next.held = true;
                    handlers.onHold();
                }, holdMs),
            };
            press = next;
            handlers.onStart();
        },
        move(id: number, x: number, y: number) {
            if (!press || press.id !== id || press.held) return;
            if (Math.hypot(x - press.x, y - press.y) > slop) end("moved");
        },
        up(id: number) {
            if (press?.id !== id) return;
            end(press.held ? "held" : "tap");
        },
        /** 브라우저가 누르기를 가져갔거나(스크롤) 화면이 사라진다 */
        cancel() {
            end(press?.held ? "held" : "cancelled");
        },
    };
}
