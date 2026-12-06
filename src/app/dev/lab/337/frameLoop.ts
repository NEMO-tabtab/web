/*
 * 화면이 갱신될 때마다 한 번씩 그리는 반복(#342).
 *
 * 예전에는 그리는 도중에 카메라를 움직이면 '움직였다'는 알림이 나와 그 처리기가 "다음 갱신 때 그려 달라"고 한 번 예약하고,
 * 그리기가 끝날 때도 같은 예약을 했다. 한 번 돌 때마다 예약이 두 개씩 생겨, 돌리는 동안에는 한 번 갱신될 때 그리기가
 * 수십 번 돌았다(컴퓨터에서 평균 79~175번). 여기서는 예약 핸들을 하나만 두고, 그리는 중에 들어온 요청은
 * 끝난 뒤에 한 번으로 합친다. 어떤 경우에도 한 번 갱신에 그리기는 한 번이다.
 */

export interface FrameLoopDeps {
    request: (callback: (now: number) => void) => number;
    cancel: (handle: number) => void;
}

export interface FrameLoop {
    /** 다음 갱신에서 한 번 그려 달라고 요청한다. 이미 예약돼 있거나 그리는 중이면 합친다 */
    invalidate(): void;
    /** 예약을 취소한다 */
    cancel(): void;
}

/**
 * @param tick 그린다. `true` 를 돌려주면 다음 갱신에도 이어서 그린다(움직임이 남아 있을 때). `false` 면 멈춘다.
 */
export function createFrameLoop(
    tick: (now: number) => boolean,
    deps: FrameLoopDeps = {
        request: (callback) => requestAnimationFrame(callback),
        cancel: (handle) => cancelAnimationFrame(handle),
    },
): FrameLoop {
    let handle = 0;
    let running = false;
    let wanted = false;

    const schedule = () => {
        if (handle === 0) handle = deps.request(frame);
    };

    const frame = (now: number) => {
        handle = 0;
        running = true;
        wanted = false;
        let again = false;
        try {
            again = tick(now);
        } finally {
            running = false;
        }
        // 그리는 중에 요청이 들어왔어도 한 번으로 합친다
        if (again || wanted) schedule();
    };

    return {
        invalidate() {
            if (running) wanted = true;
            else schedule();
        },
        cancel() {
            if (handle !== 0) deps.cancel(handle);
            handle = 0;
            wanted = false;
        },
    };
}
