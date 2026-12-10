import { afterEach, describe, expect, it, vi } from "vitest";

import { waitForWorker } from "./env";

/** 서비스 워커 컨테이너를 가짜로 세운다. `fire` 로 controllerchange 를 일으킬 수 있다 */
function stubWorker(options: { ready: Promise<unknown>; controller?: unknown }) {
    const listeners = new Set<() => void>();
    const container = {
        ready: options.ready,
        controller: options.controller ?? null,
        addEventListener: (_type: string, listener: () => void) => void listeners.add(listener),
        removeEventListener: (_type: string, listener: () => void) => void listeners.delete(listener),
    };
    vi.stubGlobal("navigator", { serviceWorker: container });
    return {
        container,
        listeners,
        fire: () => {
            container.controller = {};
            for (const listener of [...listeners]) listener();
        },
    };
}

describe("서비스 워커가 맡을 때까지 기다리기(#340·#457)", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it("서비스 워커를 쓸 수 없는 환경이면 false", async () => {
        vi.stubGlobal("navigator", {});
        expect(await waitForWorker(new AbortController().signal)).toBe(false);
    });

    it("이미 맡고 있으면 바로 true", async () => {
        stubWorker({ ready: Promise.resolve({}), controller: {} });
        expect(await waitForWorker(new AbortController().signal)).toBe(true);
    });

    it("설치가 끝난 뒤 맡게 되면(controllerchange) true 이고 듣던 것을 거둔다", async () => {
        const world = stubWorker({ ready: Promise.resolve({}) });
        const promise = waitForWorker(new AbortController().signal);
        await vi.waitFor(() => expect(world.listeners.size).toBe(1));
        world.fire();
        expect(await promise).toBe(true);
        expect(world.listeners.size).toBe(0);
    });

    it("설치가 끝났는데 끝내 맡지 않으면 시간 제한 뒤 false", async () => {
        vi.useFakeTimers();
        const world = stubWorker({ ready: Promise.resolve({}) });
        const promise = waitForWorker(new AbortController().signal, 1000);
        await vi.advanceTimersByTimeAsync(1000);
        expect(await promise).toBe(false);
        expect(world.listeners.size).toBe(0);
    });

    it("아직 설치 중이어도(ready 가 오지 않아도) 화면을 벗어나 멈추라는 신호가 오면 false", async () => {
        stubWorker({ ready: new Promise(() => {}) });
        const controller = new AbortController();
        const promise = waitForWorker(controller.signal);
        controller.abort();
        expect(await promise).toBe(false);
    });

    it("멈추라는 신호를 받은 채 부르면 바로 false", async () => {
        stubWorker({ ready: Promise.resolve({}), controller: {} });
        const controller = new AbortController();
        controller.abort();
        expect(await waitForWorker(controller.signal)).toBe(false);
    });

    it("설치가 실패하면 false", async () => {
        stubWorker({ ready: Promise.reject(new Error("install")) });
        expect(await waitForWorker(new AbortController().signal)).toBe(false);
    });
});
