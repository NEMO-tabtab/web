import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startFontPrefetch, type FontSources } from "./background";

const ORIGIN = "https://nemo.example";
const media = (name: string) => `${ORIGIN}/_next/static/media/${name}.woff2`;
const NAMES = ["a", "b", "c", "d", "e"];
const faceOf = (name: string) => ({
    family: "__Gaegu_abc",
    src: `url(/_next/static/media/${name}.woff2) format("woff2")`,
});

interface World {
    connection?: { type?: string; saveData?: boolean };
    online?: boolean;
    worker?: boolean;
    stored?: string[];
    failFetch?: boolean;
    storage?: { quota: number; usage: number };
    faces?: { family: string; src: string }[];
}

/** 브라우저의 서비스 워커, 캐시, 저장소, 네트워크를 가짜로 세운다 */
function setup(world: World = {}) {
    const stored = new Set(world.stored ?? []);
    const fetched: string[] = [];
    const store = new Map<string, string>();
    vi.stubGlobal("navigator", {
        onLine: world.online ?? true,
        serviceWorker: {
            ready: Promise.resolve({}),
            controller: world.worker === false ? null : {},
            addEventListener: () => {},
            removeEventListener: () => {},
        },
        connection: world.connection ?? { type: "wifi" },
        storage: {
            estimate: async () => world.storage ?? { quota: 8e9, usage: 1e8 },
            persisted: async () => true,
        },
    });
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
    });
    const sources: FontSources = {
        faces: () => world.faces ?? NAMES.map(faceOf),
        origin: ORIGIN,
        deps: {
            match: async (url) => (stored.has(url) ? {} : undefined),
            fetch: async (url) => {
                fetched.push(url);
                if (world.failFetch) return new Response("no", { status: 500 });
                stored.add(url);
                return new Response("x");
            },
        },
    };
    return { sources, fetched, stored, store };
}

const run = (sources: FontSources, signal = new AbortController().signal) => startFontPrefetch(signal, sources);

describe("백그라운드로 개구 글꼴 받기(#457)", () => {
    beforeEach(() => {
        vi.useRealTimers();
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("Wi-Fi 이고 받아 둔 조각이 없으면 모든 조각을 받는다", async () => {
        const { sources, fetched } = setup();
        await run(sources);
        expect(fetched.sort()).toEqual(NAMES.map(media).sort());
    });

    it("이미 받아 둔 조각은 다시 받지 않고 모자란 것만 받는다", async () => {
        const { sources, fetched } = setup({ stored: [media("a"), media("c")] });
        await run(sources);
        expect(fetched.sort()).toEqual([media("b"), media("d"), media("e")]);
    });

    it("모두 받아 둔 뒤에는 아무것도 받지 않는다(두 번째 방문)", async () => {
        const { sources, fetched } = setup({ stored: NAMES.map(media) });
        await run(sources);
        expect(fetched).toEqual([]);
    });

    it("모바일 데이터이면 받지 않는다", async () => {
        const { sources, fetched } = setup({ connection: { type: "cellular" } });
        await run(sources);
        expect(fetched).toEqual([]);
    });

    it("연결 종류를 알 수 없으면(사파리 등) 받지 않는다", async () => {
        const { sources, fetched } = setup({ connection: {} });
        await run(sources);
        expect(fetched).toEqual([]);
    });

    it("데이터 절약 모드이면 받지 않는다", async () => {
        const { sources, fetched } = setup({ connection: { type: "wifi", saveData: true } });
        await run(sources);
        expect(fetched).toEqual([]);
    });

    it("오프라인이면 받지 않는다", async () => {
        const { sources, fetched } = setup({ online: false });
        await run(sources);
        expect(fetched).toEqual([]);
    });

    it("남은 저장 공간이 모자라면 받지 않는다(30MB 아래)", async () => {
        const { sources, fetched } = setup({ storage: { quota: 100_000_000, usage: 80_000_000 } });
        await run(sources);
        expect(fetched).toEqual([]);
    });

    it("모델보다 낮은 바닥을 쓴다 — 남은 공간이 100MB 여도 받는다", async () => {
        const { sources, fetched } = setup({ storage: { quota: 600_000_000, usage: 500_000_000 } });
        await run(sources);
        expect(fetched).toHaveLength(NAMES.length);
    });

    it("글꼴 규칙이 없으면(개발 서버 등) 아무것도 받지 않는다", async () => {
        const { sources, fetched } = setup({ faces: [] });
        await run(sources);
        expect(fetched).toEqual([]);
    });

    it("개구가 아닌 글꼴 조각은 받지 않는다", async () => {
        const { sources, fetched } = setup({
            faces: [
                faceOf("a"),
                { family: "__Other_abc", src: 'url(/_next/static/media/other.woff2) format("woff2")' },
            ],
        });
        await run(sources);
        expect(fetched).toEqual([media("a")]);
    });

    it("받기에 실패하면 시도한 때를 적어 두고, 곧바로 다시 시도하지 않는다", async () => {
        const { sources, fetched, store } = setup({ failFetch: true });
        await run(sources);
        const first = fetched.length;
        expect(first).toBeGreaterThan(0);
        expect(store.get("nemo:font-prefetch:attempt")).toBeDefined();
        await run(sources);
        expect(fetched.length).toBe(first);
    });

    it("성공하면 시도 기록을 지운다", async () => {
        const { sources, store } = setup();
        await run(sources);
        expect(store.has("nemo:font-prefetch:attempt")).toBe(false);
    });

    it("멈추라는 신호를 받은 채 부르면 아무것도 받지 않는다", async () => {
        const { sources, fetched } = setup();
        const controller = new AbortController();
        controller.abort();
        await run(sources, controller.signal);
        expect(fetched).toEqual([]);
    });

    it("서비스 워커가 맡지 않았으면(받아도 저장되지 않음) 받지 않는다", async () => {
        const controller = new AbortController();
        const { sources, fetched } = setup({ worker: false });
        // 맡지 않은 채로 기다리다 신호를 받으면 끝난다
        const promise = run(sources, controller.signal);
        controller.abort();
        await promise;
        expect(fetched).toEqual([]);
    });

    it("돌던 것이 멈춘 뒤에 새로 부르면 새 신호로 다시 시작한다", async () => {
        const { sources, fetched } = setup();
        const first = new AbortController();
        const promise = run(sources, first.signal);
        first.abort();
        await promise;
        await run(sources);
        expect(fetched.length).toBeGreaterThan(0);
    });
});
