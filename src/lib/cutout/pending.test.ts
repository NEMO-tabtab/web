import { describe, expect, it } from "vitest";

import {
    MAX_FAILED,
    dismissOffer,
    pendingCutouts,
    readFailed,
    rememberFailed,
    shouldOffer,
    type KeyValueStore,
} from "./pending";

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
};

const entry = (productId: string, cover?: { id: string; cut?: boolean }) => ({
    product: { id: productId },
    cover: cover ? { id: cover.id, cutout: cover.cut ? { method: "auto" as const } : null } : undefined,
});

describe("pendingCutouts", () => {
    it("사진은 있는데 오리지 않았고, 못 오린 적도 없는 물건만 센다", () => {
        const covers = [
            entry("a", { id: "ia" }),
            entry("b", { id: "ib", cut: true }),
            entry("c"),
            entry("d", { id: "id" }),
        ];
        expect(pendingCutouts(covers, new Set())).toEqual(["a", "d"]);
        expect(pendingCutouts(covers, new Set(["id"]))).toEqual(["a"]);
    });
});

describe("못 오린 사진 적어 두기", () => {
    it("적어 둔 것을 읽고, 같은 것은 한 번만 적는다", () => {
        const store = memoryStore();
        rememberFailed("x", store);
        rememberFailed("y", store);
        rememberFailed("x", store);
        expect([...readFailed(store)].sort()).toEqual(["x", "y"]);
    });

    it(`${MAX_FAILED}개를 넘으면 오래된 것부터 잊는다`, () => {
        const store = memoryStore();
        for (let i = 0; i <= MAX_FAILED; i++) rememberFailed(`p${i}`, store);
        const failed = readFailed(store);
        expect(failed.size).toBe(MAX_FAILED);
        expect(failed.has("p0")).toBe(false);
        expect(failed.has(`p${MAX_FAILED}`)).toBe(true);
    });

    it("저장소가 없거나 내용이 깨졌으면 빈 것으로 본다", () => {
        expect(readFailed(null).size).toBe(0);
        const store = memoryStore();
        store.data.set("nemo:cutout-failed", "{깨짐");
        expect(readFailed(store).size).toBe(0);
    });
});

describe("한꺼번에 오리기 줄", () => {
    it("오리지 않은 물건이 없으면 보이지 않는다", () => {
        expect(shouldOffer(0, memoryStore())).toBe(false);
        expect(shouldOffer(3, memoryStore())).toBe(true);
    });

    it("닫으면 그때보다 늘었을 때만 다시 보인다", () => {
        const store = memoryStore();
        dismissOffer(3, store);
        expect(shouldOffer(3, store)).toBe(false);
        expect(shouldOffer(2, store)).toBe(false);
        expect(shouldOffer(4, store)).toBe(true);
    });
});
