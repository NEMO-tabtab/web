import { beforeEach, describe, expect, it } from "vitest";

import type { StatsPayload } from "@/lib/api/stats";

import { FLUSH_DELAY_MS, MAX_FAILURES, createStats, type StatsDeps } from "./client";
import { INSTALL_ID_KEY, QUEUE_KEY, writeConsent, type KeyValueStore } from "./consent";
import { QUEUE_MAX } from "./queue";

const ID = "3f2b6c1e-8a64-4d0e-9b7a-2c5d1e0f4a11";

function setup(overrides: Partial<StatsDeps> = {}, options: { consent?: "granted" | "denied" | "unset" } = {}) {
    const data = new Map<string, string>();
    const store: KeyValueStore = {
        getItem: (key) => data.get(key) ?? null,
        setItem: (key, value) => void data.set(key, value),
        removeItem: (key) => void data.delete(key),
    };
    const sent: StatsPayload[] = [];
    const scheduled: { run: () => void; ms: number }[] = [];
    let clock = 1_000_000;
    const state = { fail: null as unknown, calls: 0 };

    const deps: StatsDeps = {
        enabled: true,
        store: () => store,
        send: async (payload) => {
            state.calls += 1;
            if (state.fail) throw state.fail;
            sent.push(JSON.parse(JSON.stringify(payload)));
        },
        now: () => clock++,
        appVersion: "0.3.1",
        schedule: (run, ms) => scheduled.push({ run, ms }),
        ...overrides,
    };
    const consent = options.consent ?? "granted";
    if (consent !== "unset") writeConsent(consent, store, () => ID);
    return { stats: createStats(deps), data, store, sent, scheduled, state };
}

const stored = (data: Map<string, string>) => JSON.parse(data.get(QUEUE_KEY) ?? "[]") as { name: string }[];

describe("동의와 설정이 없으면 아무것도 하지 않는다", () => {
    it("동의하지 않았으면 쌓지도 보내지도 않는다", async () => {
        const { stats, data, sent, scheduled } = setup({}, { consent: "unset" });
        stats.track("listing_cleared", {});
        expect(data.has(QUEUE_KEY)).toBe(false);
        expect(scheduled).toHaveLength(0);
        expect(await stats.flush()).toBe("off");
        expect(sent).toHaveLength(0);
    });

    it("거절했으면 쌓지도 보내지도 않는다", async () => {
        const { stats, data, sent } = setup({}, { consent: "denied" });
        stats.track("listing_cleared", {});
        expect(data.has(QUEUE_KEY)).toBe(false);
        expect(await stats.flush()).toBe("off");
        expect(sent).toHaveLength(0);
    });

    it("설정이 꺼져 있으면 동의했어도 아무것도 하지 않는다", async () => {
        const { stats, data, sent } = setup({ enabled: false });
        stats.track("listing_cleared", {});
        expect(data.has(QUEUE_KEY)).toBe(false);
        expect(await stats.flush()).toBe("off");
        expect(sent).toHaveLength(0);
    });

    it("저장소를 쓸 수 없으면 아무것도 하지 않는다", async () => {
        const { stats, sent } = setup({ store: () => null });
        stats.track("listing_cleared", {});
        expect(await stats.flush()).toBe("off");
        expect(sent).toHaveLength(0);
    });
});

describe("쌓기", () => {
    it("항목을 기기에 쌓고, 잠시 뒤 보내도록 한 번만 예약한다", () => {
        const { stats, data, scheduled } = setup();
        stats.track("listing_set", { kind: "sell", priced: true });
        stats.track("card_opened", { kind: "sell" });
        expect(stored(data).map((each) => each.name)).toEqual(["listing_set", "card_opened"]);
        expect(scheduled).toHaveLength(1);
        expect(scheduled[0].ms).toBe(FLUSH_DELAY_MS);
    });

    it("허용 목록에 맞지 않는 항목은 쌓지 않는다", () => {
        const { stats, data } = setup();
        stats.track("listing_set", { kind: "auction", priced: true } as never);
        stats.track("not_an_event" as never, {} as never);
        expect(data.has(QUEUE_KEY)).toBe(false);
    });

    it("기록의 내용이 섞여 들어와도 기기에 쌓이는 것은 목록의 칸뿐이다", () => {
        const { stats, data } = setup();
        stats.track("product_saved", {
            source: "add",
            photo: true,
            series: true,
            name: "비밀 물건",
            price: 4500,
        } as never);
        const raw = data.get(QUEUE_KEY)!;
        expect(raw).not.toContain("비밀 물건");
        expect(raw).not.toContain("4500");
    });

    it("200개를 넘게 쌓이면 오래된 것부터 버린다", () => {
        const { stats, data } = setup();
        for (let i = 0; i < QUEUE_MAX + 20; i++) stats.track("listing_cleared", {});
        expect(stored(data)).toHaveLength(QUEUE_MAX);
    });
});

describe("보내기", () => {
    let ctx: ReturnType<typeof setup>;
    beforeEach(() => {
        ctx = setup();
    });

    it("설치 번호·앱 버전과 함께 쌓인 항목을 보내고, 받으면 기기에서 지운다", async () => {
        ctx.stats.track("listing_set", { kind: "swap", priced: false });
        expect(await ctx.stats.flush()).toBe("sent");
        expect(ctx.sent).toHaveLength(1);
        expect(ctx.sent[0]).toMatchObject({ installId: ID, appVersion: "0.3.1" });
        expect(ctx.sent[0].events).toHaveLength(1);
        expect(ctx.sent[0].events[0]).toMatchObject({ name: "listing_set", props: { kind: "swap", priced: false } });
        expect(ctx.data.has(QUEUE_KEY)).toBe(false);
    });

    it("보내는 것에는 로그인 정보나 계정 번호가 없다", async () => {
        ctx.stats.track("app_open", { display: "twa", version: "0.3.1" });
        await ctx.stats.flush();
        const text = JSON.stringify(ctx.sent[0]);
        expect(Object.keys(ctx.sent[0]).sort()).toEqual(["appVersion", "events", "installId", "sentAt"]);
        expect(text).not.toMatch(/token|userIdx|email|password/i);
    });

    it("쌓인 것이 없으면 보내지 않는다", async () => {
        expect(await ctx.stats.flush()).toBe("empty");
        expect(ctx.sent).toHaveLength(0);
    });

    it("50개까지 한 묶음으로 보내고, 남은 것은 이어서 보내도록 예약한다", async () => {
        for (let i = 0; i < 120; i++) ctx.stats.track("listing_cleared", {});
        // 예약된 시간이 되어 실제로 보내진다
        ctx.scheduled.splice(0)[0].run();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(ctx.sent[0].events).toHaveLength(50);
        expect(stored(ctx.data)).toHaveLength(70);
        expect(ctx.scheduled).toHaveLength(1);
    });

    it("보내는 동안 새로 쌓인 항목은 지우지 않는다", async () => {
        ctx.stats.track("listing_cleared", {});
        const slow = setup({
            send: async () => {
                // 보내는 사이에 다른 곳에서 항목이 쌓였다
                slow.stats.track("card_opened", { kind: "sell" });
            },
        });
        slow.stats.track("listing_cleared", {});
        await slow.stats.flush();
        expect(stored(slow.data).map((each) => each.name)).toEqual(["card_opened"]);
    });

    it("보내는 중에 또 부르면 겹쳐 보내지 않는다", async () => {
        let release: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => (release = resolve));
        const busy = setup({ send: () => gate });
        busy.stats.track("listing_cleared", {});
        const first = busy.stats.flush();
        expect(await busy.stats.flush()).toBe("busy");
        release();
        await first;
    });
});

describe("보내지 못할 때", () => {
    it("서버에 닿지 못하면 기기에 그대로 두고 다음에 다시 보낸다", async () => {
        const ctx = setup();
        ctx.state.fail = Object.assign(new Error("응답을 받지 못했습니다"), { kind: "network" });
        ctx.stats.track("listing_cleared", {});
        expect(await ctx.stats.flush()).toBe("failed");
        expect(stored(ctx.data)).toHaveLength(1);

        ctx.state.fail = null;
        expect(await ctx.stats.flush()).toBe("sent");
        expect(ctx.data.has(QUEUE_KEY)).toBe(false);
    });

    it(`잇달아 ${MAX_FAILURES}번 못 보내면 이번에는 그만둔다`, async () => {
        const ctx = setup();
        ctx.state.fail = Object.assign(new Error("시간 초과"), { kind: "timeout" });
        ctx.stats.track("listing_cleared", {});
        for (let i = 0; i < MAX_FAILURES; i++) await ctx.stats.flush();
        const calls = ctx.state.calls;
        await ctx.stats.flush();
        await ctx.stats.flush();
        expect(ctx.state.calls).toBe(calls);
        expect(stored(ctx.data)).toHaveLength(1);
    });

    it("서버가 모양이 틀렸다고 거절하면(400) 그 묶음은 버린다", async () => {
        const ctx = setup();
        ctx.state.fail = Object.assign(new Error("잘못된 요청"), { kind: "http", status: 400 });
        ctx.stats.track("listing_cleared", {});
        ctx.stats.track("card_opened", { kind: "swap" });
        expect(await ctx.stats.flush()).toBe("sent");
        expect(ctx.data.has(QUEUE_KEY)).toBe(false);
    });

    it("서버가 고장(500)이면 버리지 않고 둔다", async () => {
        const ctx = setup();
        ctx.state.fail = Object.assign(new Error("서버 오류"), { kind: "http", status: 500 });
        ctx.stats.track("listing_cleared", {});
        expect(await ctx.stats.flush()).toBe("failed");
        expect(stored(ctx.data)).toHaveLength(1);
    });
});

describe("동의를 끄면", () => {
    it("설치 번호와 쌓아 둔 항목이 지워져 더는 보내지 않는다", async () => {
        const ctx = setup();
        ctx.stats.track("listing_cleared", {});
        writeConsent("denied", ctx.store);
        expect(ctx.data.has(INSTALL_ID_KEY)).toBe(false);
        expect(ctx.data.has(QUEUE_KEY)).toBe(false);
        expect(await ctx.stats.flush()).toBe("off");
        expect(ctx.sent).toHaveLength(0);
    });
});
