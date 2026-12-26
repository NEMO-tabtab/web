/*
 * 바코드 스캔의 초점 도우미(#507) — 카메라와 화면 없이 테스트할 수 있는 것만 둔다.
 * - 화면을 누른 자리를 카메라 원본 영상의 자리(0~1)로 바꾼다.
 * - 한동안 읽히지 않으면 초점을 다시 맞출 때를 가른다.
 */

/** 카메라 원본 영상 안의 자리. 왼쪽 위가 (0, 0), 오른쪽 아래가 (1, 1) */
export interface FocusPoint {
    x: number;
    y: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;

/**
 * 화면의 상자 안을 눌렀을 때, 그 자리가 카메라 원본 영상의 어디인지.
 * 영상은 상자를 꽉 채우도록(object-cover) 가운데를 맞춰 잘려 보이므로, 보이지 않는 가장자리만큼 밀어서 센다.
 * `tap` 은 상자의 왼쪽 위에서 잰 px 이다. 상자나 영상의 크기를 아직 모르면 null.
 */
export function tapToFrame(
    tap: { x: number; y: number },
    box: { width: number; height: number },
    video: { width: number; height: number },
): FocusPoint | null {
    if (!(box.width > 0 && box.height > 0 && video.width > 0 && video.height > 0)) return null;
    if (!Number.isFinite(tap.x) || !Number.isFinite(tap.y)) return null;

    const scale = Math.max(box.width / video.width, box.height / video.height);
    const shownWidth = video.width * scale;
    const shownHeight = video.height * scale;
    return {
        x: round4(clamp01((tap.x - (box.width - shownWidth) / 2) / shownWidth)),
        y: round4(clamp01((tap.y - (box.height - shownHeight) / 2) / shownHeight)),
    };
}

/** 초점을 저절로 다시 맞추는 때. 바코드가 읽히지 않은 채 시간이 흐르면 카메라에 한 번 다시 맞춰 달라고 한다 */
export const AUTO_REFOCUS = {
    /** 스캔을 시작하거나 화면을 누른 지 이만큼(ms) 지나도 읽히지 않으면 처음 다시 맞춘다 */
    firstAfterMs: 2_500,
    /** 그 뒤로는 이 간격(ms)마다 */
    everyMs: 3_000,
    /** 한 번 스캔하는 동안(화면을 누르면 다시 셈) 저절로 맞추는 가장 많은 횟수 */
    maxPerScan: 6,
} as const;

/** 초점을 맞춰 달라는 요청을 받는 쪽 — 카메라(`Camera`)가 이 모양이다 */
export interface FocusTarget {
    refocus: () => Promise<boolean>;
    focusAt: (point: FocusPoint) => Promise<boolean>;
}

export interface FocusAssist {
    /** 해독을 시도할 때마다 부른다. 다시 맞출 때가 되어 요청을 보냈으면 true */
    tick: (now: number) => boolean;
    /** 사용자가 화면을 눌렀다. 누른 자리를 알면 그곳에, 모르면 가운데 기준으로 다시 맞춘다. 저절로 맞추는 횟수는 새로 센다 */
    tap: (point: FocusPoint | null, now: number) => void;
    /** 지금까지 저절로 맞춘 횟수(화면을 누르면 0으로 돌아간다) */
    readonly autoCount: number;
}

/**
 * 스캔 한 번의 초점 도우미를 만든다. `startedAt` 은 스캔을 시작한 때(ms).
 * 요청이 끝나기 전에는 저절로 또 보내지 않는다 — 초점을 맞추는 동안 화면이 잠깐 흐려지는데, 겹쳐 보내면 더 오래 흐려진다.
 * 요청이 실패해도(카메라가 거절 등) 던지지 않는다. 그 기기에서는 그냥 아무 일도 일어나지 않는다.
 */
export function createFocusAssist(target: FocusTarget, startedAt: number, rules = AUTO_REFOCUS): FocusAssist {
    let lastAt = startedAt;
    let autoCount = 0;
    let inFlight = 0;

    const send = (request: () => Promise<boolean>) => {
        inFlight += 1;
        let pending: Promise<boolean>;
        try {
            pending = request();
        } catch {
            pending = Promise.resolve(false);
        }
        void pending
            .catch(() => false)
            .finally(() => {
                inFlight -= 1;
            });
    };

    return {
        tick(now) {
            if (inFlight > 0 || autoCount >= rules.maxPerScan) return false;
            const wait = autoCount === 0 ? rules.firstAfterMs : rules.everyMs;
            if (now - lastAt < wait) return false;
            lastAt = now;
            autoCount += 1;
            send(() => target.refocus());
            return true;
        },
        tap(point, now) {
            lastAt = now;
            autoCount = 0;
            send(() => (point ? target.focusAt(point) : target.refocus()));
        },
        get autoCount() {
            return autoCount;
        },
    };
}
