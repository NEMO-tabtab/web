import { describe, expect, it } from "vitest";

import { INSTALL_ID_KEY, writeConsent, type KeyValueStore } from "./consent";
import { DAILY_KEY, detectDisplay, trackDaily, type DailyDeps } from "./daily";

function setup(options: { consent?: "granted" | "denied" | "unset"; counts?: DailyDeps["counts"]; day?: Date } = {}) {
    const data = new Map<string, string>();
    const store: KeyValueStore = {
        getItem: (key) => data.get(key) ?? null,
        setItem: (key, value) => void data.set(key, value),
        removeItem: (key) => void data.delete(key),
    };
    const tracked: { name: string; props: unknown }[] = [];
    const consent = options.consent ?? "granted";
    if (consent !== "unset") writeConsent(consent, store, () => "3f2b6c1e-8a64-4d0e-9b7a-2c5d1e0f4a11");
    let day = options.day ?? new Date(2026, 11, 8, 10, 0);
    const deps: DailyDeps = {
        store,
        track: (name, props) => void tracked.push({ name, props }),
        now: () => day,
        display: "twa",
        appVersion: "0.3.1",
        counts: options.counts ?? (async () => ({ products: 37, listed: 3 })),
    };
    return { deps, data, tracked, setDay: (next: Date) => (day = next) };
}

describe("어떻게 열었는지", () => {
    it("안드로이드 앱(TWA)이면 twa, 홈 화면에 추가한 앱이면 standalone, 그 밖은 browser", () => {
        expect(detectDisplay({ referrer: "android-app://nemo.app/", standalone: true })).toBe("twa");
        expect(detectDisplay({ referrer: "", standalone: true })).toBe("standalone");
        expect(detectDisplay({ referrer: "https://www.google.com/", standalone: false })).toBe("browser");
        expect(detectDisplay({ referrer: "", standalone: false })).toBe("browser");
    });
});

describe("하루에 한 번 남기기", () => {
    it("동의했으면 앱 열기와 물건 수 구간을 남기고 오늘 표시를 한다", async () => {
        const { deps, tracked, data } = setup();
        expect(await trackDaily(deps)).toBe(true);
        expect(tracked).toEqual([
            { name: "app_open", props: { display: "twa", version: "0.3.1" } },
            { name: "snapshot", props: { products: "20-99", listed: "1-4" } },
        ]);
        expect(data.get(DAILY_KEY)).toBe("2026-12-08");
    });

    it("정확한 개수가 아니라 구간만 남긴다", async () => {
        const { deps, tracked } = setup({ counts: async () => ({ products: 37, listed: 3 }) });
        await trackDaily(deps);
        const text = JSON.stringify(tracked);
        expect(text).not.toContain("37");
        expect(text).not.toContain('"3"');
    });

    it("같은 날 또 열어도 다시 남기지 않고, 다음 날에는 남긴다", async () => {
        const ctx = setup();
        expect(await trackDaily(ctx.deps)).toBe(true);
        expect(await trackDaily(ctx.deps)).toBe(false);
        expect(ctx.tracked).toHaveLength(2);

        ctx.setDay(new Date(2026, 11, 9, 0, 30));
        expect(await trackDaily(ctx.deps)).toBe(true);
        expect(ctx.tracked).toHaveLength(4);
    });

    it("동의하지 않았거나 거절했으면 아무것도 남기지 않고 개수를 세지도 않는다", async () => {
        for (const consent of ["unset", "denied"] as const) {
            let counted = false;
            const { deps, tracked, data } = setup({
                consent,
                counts: async () => {
                    counted = true;
                    return { products: 1, listed: 0 };
                },
            });
            expect(await trackDaily(deps)).toBe(false);
            expect(tracked).toHaveLength(0);
            expect(counted).toBe(false);
            expect(data.has(DAILY_KEY)).toBe(false);
        }
    });

    it("저장소가 없으면 아무것도 하지 않는다", async () => {
        const { deps, tracked } = setup();
        expect(await trackDaily({ ...deps, store: null })).toBe(false);
        expect(tracked).toHaveLength(0);
    });

    it("개수를 세지 못하면 남기지 않고 오늘 표시도 하지 않는다(다음에 다시 시도한다)", async () => {
        const { deps, tracked, data } = setup({
            counts: async () => {
                throw new Error("저장소를 읽지 못함");
            },
        });
        expect(await trackDaily(deps)).toBe(false);
        expect(tracked).toHaveLength(0);
        expect(data.has(DAILY_KEY)).toBe(false);
    });

    it("동의를 끄면 설치 번호와 함께 지워지지만 오늘 표시는 다음 동의 때도 같은 날에는 다시 남기지 않는다", async () => {
        const ctx = setup();
        await trackDaily(ctx.deps);
        writeConsent("denied", ctx.deps.store);
        expect(ctx.data.has(INSTALL_ID_KEY)).toBe(false);
        writeConsent("granted", ctx.deps.store, () => "11111111-1111-4111-8111-111111111111");
        expect(await trackDaily(ctx.deps)).toBe(false);
    });
});
