import { afterEach, describe, expect, it, vi } from "vitest";

import { openCamera } from "./camera";

/*
 * 진짜 카메라 없이, 카메라가 알려 주는 기능(getCapabilities)과 요청(applyConstraints)만 흉내 내서
 * 초점을 다시 맞춰 달라는 요청이 알맞게 나가는지 본다(#507).
 * 이것은 요청이 나가는 모습을 보는 것일 뿐, 실제 휴대폰에서 초점이 좋아졌는지는 알려 주지 않는다.
 */

type Advanced = Record<string, unknown>;

interface Options {
    capabilities?: Record<string, unknown>;
    /** 브라우저가 누른 자리(pointsOfInterest)를 지원한다고 알리는가 */
    pointsOfInterest?: boolean;
    /** 이 요청을 거절한다 */
    reject?: (constraint: Advanced) => boolean;
}

function setup(options: Options = {}) {
    const track = {
        getCapabilities: () => options.capabilities ?? {},
        applyConstraints: vi.fn(async (constraints: { advanced?: Advanced[] }) => {
            if (options.reject?.(constraints.advanced?.[0] ?? {})) throw new Error("rejected");
        }),
        stop: vi.fn(),
    };
    const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
    vi.stubGlobal("navigator", {
        mediaDevices: {
            getUserMedia: vi.fn(async () => stream),
            getSupportedConstraints: () => ({ pointsOfInterest: options.pointsOfInterest === true }),
        },
    });
    const video = { muted: false, playsInline: false, srcObject: null as unknown, play: vi.fn(async () => {}) };
    /** 카메라에 나간 요청들(advanced 의 첫 항목)을 순서대로 */
    const requests = () => track.applyConstraints.mock.calls.map(([constraints]) => constraints.advanced?.[0] ?? {});
    return { track, video: video as unknown as HTMLVideoElement, requests };
}

const FOCUS_MODES = { focusMode: ["manual", "single-shot", "continuous"] };
const CENTER = { x: 0.5, y: 0.5 };

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("초점을 한 번 다시 맞추기", () => {
    it("카메라를 열 때 계속 초점 맞추기를 요청하고, 한 번 맞추기가 되는 카메라라고 알린다", async () => {
        const { video, requests } = setup({ capabilities: FOCUS_MODES });
        const camera = await openCamera(video);
        expect(camera.canRefocus).toBe(true);
        expect(requests()[0]).toEqual({ focusMode: "continuous" });
    });

    it("다시 맞추면 한 번 맞추기를 요청하고, 잠시 뒤 계속 맞추기로 돌아간다", async () => {
        vi.useFakeTimers();
        const { video, requests } = setup({ capabilities: FOCUS_MODES });
        const camera = await openCamera(video);
        const before = requests().length;

        const done = camera.refocus();
        await vi.advanceTimersByTimeAsync(0);
        expect(requests().slice(before)).toEqual([{ focusMode: "single-shot" }]);

        await vi.advanceTimersByTimeAsync(599);
        expect(requests().slice(before)).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(await done).toBe(true);
        expect(requests().slice(before)).toEqual([{ focusMode: "single-shot" }, { focusMode: "continuous" }]);
    });

    it("누른 자리를 짚을 수 있는 브라우저에서는 그 자리를 알려 주고, 돌아갈 때 한가운데로 되돌린다", async () => {
        vi.useFakeTimers();
        const { video, requests } = setup({ capabilities: FOCUS_MODES, pointsOfInterest: true });
        const camera = await openCamera(video);
        const before = requests().length;

        const done = camera.focusAt({ x: 0.3, y: 0.7 });
        await vi.advanceTimersByTimeAsync(600);
        expect(await done).toBe(true);
        expect(requests().slice(before)).toEqual([
            { focusMode: "single-shot", pointsOfInterest: [{ x: 0.3, y: 0.7 }] },
            { focusMode: "continuous", pointsOfInterest: [CENTER] },
        ]);
    });

    it("누른 자리를 짚지 못하는 브라우저에서는 자리 없이 그냥 다시 맞춘다", async () => {
        vi.useFakeTimers();
        const { video, requests } = setup({ capabilities: FOCUS_MODES, pointsOfInterest: false });
        const camera = await openCamera(video);
        const before = requests().length;

        const done = camera.focusAt({ x: 0.3, y: 0.7 });
        await vi.advanceTimersByTimeAsync(600);
        expect(await done).toBe(true);
        expect(requests().slice(before)).toEqual([{ focusMode: "single-shot" }, { focusMode: "continuous" }]);
    });

    it("계속 맞추기가 없는 카메라는 한 번 맞춘 채로 둔다(돌려놓지 않는다)", async () => {
        vi.useFakeTimers();
        const { video, requests } = setup({ capabilities: { focusMode: ["manual", "single-shot"] } });
        const camera = await openCamera(video);
        expect(requests()).toEqual([]);

        const done = camera.refocus();
        await vi.advanceTimersByTimeAsync(600);
        expect(await done).toBe(true);
        expect(requests()).toEqual([{ focusMode: "single-shot" }]);
    });

    it("한 번 맞추기를 못 하는 카메라는 아무것도 요청하지 않고 false 를 돌려준다", async () => {
        const { video, requests } = setup({ capabilities: { focusMode: ["manual", "continuous"] } });
        const camera = await openCamera(video);
        expect(camera.canRefocus).toBe(false);
        const before = requests().length;

        expect(await camera.refocus()).toBe(false);
        expect(await camera.focusAt({ x: 0.5, y: 0.5 })).toBe(false);
        expect(requests()).toHaveLength(before);
    });

    it("기능 목록을 알려 주지 않는 카메라(아이폰 사파리 등)도 열리고, 초점 요청은 하지 않는다", async () => {
        const { video, requests } = setup({ capabilities: {} });
        const camera = await openCamera(video);
        expect(camera.canRefocus).toBe(false);
        expect(await camera.refocus()).toBe(false);
        expect(requests()).toEqual([]);
    });

    it("카메라가 요청을 거절하면 던지지 않고 false 를 돌려주며, 계속 맞추기로 돌리는 요청도 하지 않는다", async () => {
        vi.useFakeTimers();
        const { video, requests } = setup({
            capabilities: FOCUS_MODES,
            reject: (constraint) => constraint.focusMode === "single-shot",
        });
        const camera = await openCamera(video);
        const before = requests().length;

        const done = camera.refocus();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(await done).toBe(false);
        expect(requests().slice(before)).toEqual([{ focusMode: "single-shot" }]);
    });

    it("앞의 맞추기가 끝나기 전에 다시 맞추면, 앞의 것은 돌려놓지 않고 나중 것이 한 번만 돌려놓는다", async () => {
        vi.useFakeTimers();
        const { video, requests } = setup({ capabilities: FOCUS_MODES, pointsOfInterest: true });
        const camera = await openCamera(video);
        const before = requests().length;

        const first = camera.focusAt({ x: 0.2, y: 0.2 });
        await vi.advanceTimersByTimeAsync(300);
        const second = camera.focusAt({ x: 0.8, y: 0.8 });
        await vi.advanceTimersByTimeAsync(600);
        await Promise.all([first, second]);

        const sent = requests().slice(before);
        expect(sent.filter((request) => request.focusMode === "single-shot")).toHaveLength(2);
        expect(sent.filter((request) => request.focusMode === "continuous")).toEqual([
            { focusMode: "continuous", pointsOfInterest: [CENTER] },
        ]);
    });

    it("카메라를 끈 뒤에는 요청하지 않는다", async () => {
        vi.useFakeTimers();
        const { video, track, requests } = setup({ capabilities: FOCUS_MODES });
        const camera = await openCamera(video);

        // 맞추는 중에 끄면 돌려놓는 요청도 하지 않는다
        const during = camera.refocus();
        await vi.advanceTimersByTimeAsync(0);
        camera.stop();
        const before = requests().length;
        await vi.advanceTimersByTimeAsync(600);
        await during;
        expect(requests()).toHaveLength(before);
        expect(track.stop).toHaveBeenCalled();

        // 이미 끈 카메라에는 시작도 하지 않는다
        expect(await camera.refocus()).toBe(false);
        expect(requests()).toHaveLength(before);
    });
});
