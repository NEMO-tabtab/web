import { beforeEach, describe, expect, it, vi } from "vitest";

import { extendLimit, isLimitExtended, subscribeLimitExtension } from "./limitExtension";

function memoryStorage(failWrites = false) {
    const data = new Map<string, string>();
    return {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => {
            if (failWrites) throw new Error("quota");
            data.set(key, value);
        },
        removeItem: (key: string) => void data.delete(key),
    };
}

beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
});

describe("한도를 늘려 받은 기록", () => {
    it("처음에는 늘려 받지 않은 상태다", () => {
        expect(isLimitExtended()).toBe(false);
    });

    it("늘리면 적히고, 듣고 있던 화면에 알린다", () => {
        const listener = vi.fn();
        const stop = subscribeLimitExtension(listener);
        expect(extendLimit()).toBe(true);
        expect(isLimitExtended()).toBe(true);
        expect(listener).toHaveBeenCalledTimes(1);
        stop();
        extendLimit();
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it("저장소를 쓸 수 없으면 false 를 돌려주고 앱은 계속 돈다", () => {
        vi.stubGlobal("localStorage", memoryStorage(true));
        expect(extendLimit()).toBe(false);
        expect(isLimitExtended()).toBe(false);
    });
});
