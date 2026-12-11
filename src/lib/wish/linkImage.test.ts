import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { lockDevTools, unlockDevTools } from "@/lib/devTools";

import { isLinkImageOn, setLinkImageOn } from "./linkImage";

beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
        localStorage: {
            getItem: (key: string) => store.get(key) ?? null,
            setItem: (key: string, value: string) => void store.set(key, value),
            removeItem: (key: string) => void store.delete(key),
        },
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("찜의 링크 그림 설정", () => {
    it("처음에는 꺼져 있다", () => {
        unlockDevTools();
        expect(isLinkImageOn()).toBe(false);
    });

    it("개발자 메뉴를 연 기기에서 켜면 켜지고, 끄면 꺼진다", () => {
        unlockDevTools();
        setLinkImageOn(true);
        expect(isLinkImageOn()).toBe(true);

        setLinkImageOn(false);
        expect(isLinkImageOn()).toBe(false);
    });

    it("개발자 메뉴를 잠그면 켜 두었어도 보이지 않는다", () => {
        unlockDevTools();
        setLinkImageOn(true);

        lockDevTools();

        expect(isLinkImageOn()).toBe(false);
    });
});
