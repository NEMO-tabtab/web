import { describe, expect, it, vi } from "vitest";

import { AUTO_REFOCUS, createFocusAssist, tapToFrame, type FocusPoint } from "./focus";

describe("화면을 누른 자리를 영상의 자리로 바꾸기", () => {
    it("상자와 영상의 가로세로 비율이 같으면 누른 자리의 비율이 그대로다", () => {
        const box = { width: 640, height: 360 };
        const video = { width: 1280, height: 720 };
        expect(tapToFrame({ x: 160, y: 90 }, box, video)).toEqual({ x: 0.25, y: 0.25 });
        expect(tapToFrame({ x: 0, y: 0 }, box, video)).toEqual({ x: 0, y: 0 });
        expect(tapToFrame({ x: 640, y: 360 }, box, video)).toEqual({ x: 1, y: 1 });
    });

    it("세로 상자에 가로 영상이 꽉 차게 보이면 양옆이 잘려 보이는 만큼 안쪽으로 밀린다", () => {
        // 영상 1920×1080 을 높이 640 에 맞추면 폭 1137.8 로 커지고, 상자(360)에는 가운데 부분만 보인다
        const box = { width: 360, height: 640 };
        const video = { width: 1920, height: 1080 };
        expect(tapToFrame({ x: 180, y: 320 }, box, video)).toEqual({ x: 0.5, y: 0.5 });
        expect(tapToFrame({ x: 0, y: 320 }, box, video)).toEqual({ x: 0.3418, y: 0.5 });
        expect(tapToFrame({ x: 360, y: 0 }, box, video)).toEqual({ x: 0.6582, y: 0 });
    });

    it("가로 상자에 세로 영상이 꽉 차게 보이면 위아래가 잘려 보이는 만큼 안쪽으로 밀린다", () => {
        const box = { width: 640, height: 360 };
        const video = { width: 1080, height: 1920 };
        expect(tapToFrame({ x: 320, y: 0 }, box, video)).toEqual({ x: 0.5, y: 0.3418 });
        expect(tapToFrame({ x: 320, y: 360 }, box, video)).toEqual({ x: 0.5, y: 0.6582 });
    });

    it("상자 밖을 눌렀다고 전해져도 0~1 안으로 맞춘다", () => {
        const box = { width: 640, height: 360 };
        const video = { width: 1280, height: 720 };
        expect(tapToFrame({ x: -10, y: 400 }, box, video)).toEqual({ x: 0, y: 1 });
    });

    it("상자나 영상의 크기를 아직 모르면 null", () => {
        const ok = { width: 640, height: 360 };
        expect(tapToFrame({ x: 1, y: 1 }, ok, { width: 0, height: 0 })).toBeNull();
        expect(tapToFrame({ x: 1, y: 1 }, { width: 0, height: 360 }, ok)).toBeNull();
        expect(tapToFrame({ x: Number.NaN, y: 1 }, ok, ok)).toBeNull();
    });
});

/** 요청을 받아 두었다가 `finish` 를 불러야 끝나는 가짜 카메라 */
function fakeTarget(result: boolean | "reject" | "throw" = true) {
    const waiting: Array<() => void> = [];
    const answer = () =>
        new Promise<boolean>((resolve, reject) => {
            waiting.push(() => (result === "reject" ? reject(new Error("거절")) : resolve(result === true)));
        });
    const target = {
        refocus: vi.fn(() => {
            if (result === "throw") throw new Error("던짐");
            return answer();
        }),
        focusAt: vi.fn((point: FocusPoint) => {
            void point;
            return answer();
        }),
    };
    /** 기다리던 요청을 모두 끝내고 뒷일(then)까지 돌린다 */
    const finish = async () => {
        waiting.splice(0).forEach((done) => done());
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
    };
    return { target, finish };
}

describe("초점을 저절로 다시 맞추기", () => {
    const T0 = 1_000_000;

    it("시작한 지 2.5초가 되기 전에는 맞추지 않고, 2.5초가 되면 한 번 요청한다", () => {
        const { target } = fakeTarget();
        const assist = createFocusAssist(target, T0);
        expect(assist.tick(T0)).toBe(false);
        expect(assist.tick(T0 + AUTO_REFOCUS.firstAfterMs - 1)).toBe(false);
        expect(target.refocus).not.toHaveBeenCalled();

        expect(assist.tick(T0 + AUTO_REFOCUS.firstAfterMs)).toBe(true);
        expect(target.refocus).toHaveBeenCalledTimes(1);
        expect(assist.autoCount).toBe(1);
    });

    it("요청이 끝나기 전에는 겹쳐 보내지 않는다", async () => {
        const { target, finish } = fakeTarget();
        const assist = createFocusAssist(target, T0);
        expect(assist.tick(T0 + 2_500)).toBe(true);
        // 3초가 지나도 앞의 요청이 아직 안 끝났으면 기다린다
        expect(assist.tick(T0 + 2_500 + 3_000)).toBe(false);
        await finish();
        expect(assist.tick(T0 + 2_500 + 3_000)).toBe(true);
        expect(target.refocus).toHaveBeenCalledTimes(2);
    });

    it("처음 뒤로는 3초 간격으로 맞춘다", async () => {
        const { target, finish } = fakeTarget();
        const assist = createFocusAssist(target, T0);
        const sent: number[] = [];
        for (let at = T0; at <= T0 + 12_000; at += 100) {
            if (assist.tick(at)) sent.push(at - T0);
            await finish();
        }
        expect(sent).toEqual([2_500, 5_500, 8_500, 11_500]);
    });

    it("한 번 스캔하는 동안 6번까지만 맞춘다", async () => {
        const { target, finish } = fakeTarget();
        const assist = createFocusAssist(target, T0);
        for (let at = T0; at <= T0 + 120_000; at += 250) {
            assist.tick(at);
            await finish();
        }
        expect(target.refocus).toHaveBeenCalledTimes(AUTO_REFOCUS.maxPerScan);
        expect(assist.autoCount).toBe(6);
    });

    it("화면을 누르면 누른 자리에 맞추고, 저절로 맞추는 횟수를 새로 센다", async () => {
        const { target, finish } = fakeTarget();
        const assist = createFocusAssist(target, T0);
        for (let at = T0; at <= T0 + 60_000; at += 250) {
            assist.tick(at);
            await finish();
        }
        expect(assist.autoCount).toBe(6);
        expect(assist.tick(T0 + 61_000)).toBe(false);

        const tappedAt = T0 + 70_000;
        assist.tap({ x: 0.2, y: 0.8 }, tappedAt);
        expect(target.focusAt).toHaveBeenCalledWith({ x: 0.2, y: 0.8 });
        expect(assist.autoCount).toBe(0);
        await finish();

        // 누른 뒤 2.5초 동안은 저절로 맞추지 않고, 그 뒤에 다시 시작한다
        expect(assist.tick(tappedAt + 2_499)).toBe(false);
        expect(assist.tick(tappedAt + 2_500)).toBe(true);
    });

    it("누른 자리를 모르면(영상 크기를 아직 모를 때) 그냥 다시 맞춘다", () => {
        const { target } = fakeTarget();
        const assist = createFocusAssist(target, T0);
        assist.tap(null, T0 + 100);
        expect(target.refocus).toHaveBeenCalledTimes(1);
        expect(target.focusAt).not.toHaveBeenCalled();
    });

    it("앞의 요청이 끝나기 전에 눌러도 누른 요청은 바로 보낸다", () => {
        const { target } = fakeTarget();
        const assist = createFocusAssist(target, T0);
        expect(assist.tick(T0 + 2_500)).toBe(true);
        assist.tap({ x: 0.5, y: 0.5 }, T0 + 2_700);
        expect(target.focusAt).toHaveBeenCalledTimes(1);
    });

    it("카메라가 거절하거나 던져도 멈추지 않고 이어서 동작한다", async () => {
        for (const result of ["reject", "throw"] as const) {
            const { target, finish } = fakeTarget(result);
            const assist = createFocusAssist(target, T0);
            expect(assist.tick(T0 + 2_500)).toBe(true);
            await finish();
            expect(assist.tick(T0 + 5_500)).toBe(true);
            expect(target.refocus).toHaveBeenCalledTimes(2);
        }
    });
});
