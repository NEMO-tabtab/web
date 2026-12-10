import { describe, expect, it, vi } from "vitest";

import {
    FONT_MAX_FAILURES,
    collectFontUrls,
    fontUrlsFromSrc,
    missingFontUrls,
    prefetchFontUrls,
    readFontFaces,
    type FontDeps,
    type FontFaceInfo,
} from "./prefetch";

const ORIGIN = "https://nemo.example";
const GAEGU = /gaegu/i;

const face = (family: string, src: string): FontFaceInfo => ({ family, src });
const media = (name: string) => `${ORIGIN}/_next/static/media/${name}.woff2`;

describe("글꼴 주소 뽑기(#457)", () => {
    it("src 에서 woff2 주소만 뽑는다", () => {
        expect(fontUrlsFromSrc('url(/_next/static/media/a.woff2) format("woff2")')).toEqual([
            "/_next/static/media/a.woff2",
        ]);
        expect(fontUrlsFromSrc('url("/_next/static/media/b.woff2") format("woff2")')).toEqual([
            "/_next/static/media/b.woff2",
        ]);
        expect(fontUrlsFromSrc("url('https://x.test/c.woff2?v=1') format('woff2')")).toEqual([
            "https://x.test/c.woff2?v=1",
        ]);
    });

    it("local() 이나 woff2 가 아닌 형식은 건너뛴다", () => {
        expect(fontUrlsFromSrc('local("Arial")')).toEqual([]);
        expect(fontUrlsFromSrc('url(/a.ttf) format("truetype"), url(/a.woff2) format("woff2")')).toEqual(["/a.woff2"]);
        expect(fontUrlsFromSrc("")).toEqual([]);
    });
});

describe("개구 조각 모으기(#457)", () => {
    it("개구의 조각만 규칙 순서대로 모은다", () => {
        const faces = [
            face("__Gaegu_abc", `url(/_next/static/media/one.woff2) format("woff2")`),
            face("__Other_abc", `url(/_next/static/media/other.woff2) format("woff2")`),
            face("__Gaegu_abc", `url(/_next/static/media/two.woff2) format("woff2")`),
            face("__Gaegu_abc", `url(/_next/static/media/three.woff2) format("woff2")`),
        ];
        expect(collectFontUrls(faces, { family: GAEGU, origin: ORIGIN })).toEqual([
            media("one"),
            media("two"),
            media("three"),
        ]);
    });

    it("같은 주소는 한 번만, 절대 주소와 상대 주소가 같으면 하나로 센다", () => {
        const faces = [
            face("__Gaegu_abc", `url(/_next/static/media/one.woff2) format("woff2")`),
            face("__Gaegu_abc", `url(${media("one")}) format("woff2")`),
        ];
        expect(collectFontUrls(faces, { family: GAEGU, origin: ORIGIN })).toEqual([media("one")]);
    });

    it("대체 글꼴(local)과 다른 사이트의 글꼴, next/font 가 아닌 주소는 받지 않는다", () => {
        const faces = [
            face("__Gaegu_Fallback_abc", 'local("Arial")'),
            face("__Gaegu_abc", 'url("https://fonts.gstatic.com/s/gaegu/x.woff2") format("woff2")'),
            face("__Gaegu_abc", 'url("/fonts/gaegu.woff2") format("woff2")'),
            face("__Gaegu_abc", 'url("/_next/static/media/sub/dir.woff2") format("woff2")'),
            face("__Gaegu_abc", 'url("/_next/static/media/ok.woff2") format("woff2")'),
        ];
        expect(collectFontUrls(faces, { family: GAEGU, origin: ORIGIN })).toEqual([media("ok")]);
    });

    it("글꼴 규칙이 없으면 빈 목록이다", () => {
        expect(collectFontUrls([], { family: GAEGU, origin: ORIGIN })).toEqual([]);
    });
});

describe("스타일시트에서 글꼴 규칙 읽기(#457)", () => {
    const fontRule = (family: string, src: string) => ({
        type: 5,
        style: { getPropertyValue: (name: string) => (name === "font-family" ? family : name === "src" ? src : "") },
    });

    it("글꼴 규칙을 읽고, @media 같은 묶음 안의 규칙도 읽는다", () => {
        const sheets = [
            {
                cssRules: [
                    { type: 1, style: {} },
                    fontRule("__Gaegu_a", "url(/a.woff2)"),
                    { type: 4, cssRules: [fontRule("__Gaegu_b", "url(/b.woff2)")] },
                ],
            },
        ];
        expect(readFontFaces(sheets)).toEqual([
            { family: "__Gaegu_a", src: "url(/a.woff2)" },
            { family: "__Gaegu_b", src: "url(/b.woff2)" },
        ]);
    });

    it("읽을 수 없는 스타일시트(다른 사이트)는 건너뛰고 나머지를 읽는다", () => {
        const blocked = {
            get cssRules(): never {
                throw new DOMException("blocked", "SecurityError");
            },
        };
        const sheets = [blocked, { cssRules: [fontRule("__Gaegu_a", "url(/a.woff2)")] }];
        expect(readFontFaces(sheets)).toEqual([{ family: "__Gaegu_a", src: "url(/a.woff2)" }]);
    });
});

/** 캐시와 받기를 가짜로 세운다. 받으면 캐시에 담긴다(서비스 워커가 하는 일) */
function world(options: { stored?: string[]; failing?: Set<string>; badStatus?: Set<string>; keep?: boolean } = {}) {
    const stored = new Set(options.stored ?? []);
    const fetched: string[] = [];
    let running = 0;
    let peak = 0;
    const deps: FontDeps = {
        match: async (url) => (stored.has(url) ? {} : undefined),
        fetch: async (url) => {
            fetched.push(url);
            running += 1;
            peak = Math.max(peak, running);
            await new Promise((resolve) => setTimeout(resolve, 1));
            running -= 1;
            if (options.failing?.has(url)) throw new TypeError("network");
            if (options.badStatus?.has(url)) return new Response("no", { status: 500 });
            if (options.keep !== false) stored.add(url);
            return new Response("x");
        },
    };
    return { deps, fetched, stored, peak: () => peak };
}

describe("없는 조각 찾기(#457)", () => {
    it("이미 기기에 있는 조각은 뺀다", async () => {
        const w = world({ stored: [media("a"), media("c")] });
        expect(await missingFontUrls([media("a"), media("b"), media("c"), media("d")], w.deps)).toEqual([
            media("b"),
            media("d"),
        ]);
    });

    it("캐시를 읽다 실패하면 없는 것으로 본다", async () => {
        const deps = { match: async () => Promise.reject(new Error("boom")) };
        expect(await missingFontUrls([media("a")], deps)).toEqual([media("a")]);
    });
});

describe("조각 받기(#457)", () => {
    const urls = Array.from({ length: 10 }, (_, i) => media(`f${i}`));

    it("모두 받고, 한 번에 세 개까지만 받으며, 순서를 지킨다", async () => {
        const w = world();
        const result = await prefetchFontUrls(urls, { deps: w.deps, pauseMs: 0 });
        expect(result).toBe("done");
        expect(w.fetched).toEqual(urls);
        expect(w.peak()).toBeLessThanOrEqual(3);
        expect(w.peak()).toBeGreaterThan(1);
    });

    it("한 조각이 실패해도 나머지는 받고 결과는 failed 다", async () => {
        const w = world({ failing: new Set([urls[2]]) });
        const result = await prefetchFontUrls(urls, { deps: w.deps, pauseMs: 0 });
        expect(result).toBe("failed");
        // 실패한 것 말고는 모두 받아 담겼다
        expect(urls.filter((url) => w.stored.has(url))).toHaveLength(urls.length - 1);
    });

    it("실패가 세 번 쌓이면 그만둔다", async () => {
        const all = world({ failing: new Set(urls) });
        const result = await prefetchFontUrls(urls, { deps: all.deps, pauseMs: 0, concurrency: 1 });
        expect(result).toBe("failed");
        expect(all.fetched).toHaveLength(FONT_MAX_FAILURES);
    });

    it("응답이 오류 상태여도 실패로 센다", async () => {
        const w = world({ badStatus: new Set(urls) });
        expect(await prefetchFontUrls(urls, { deps: w.deps, pauseMs: 0, concurrency: 1 })).toBe("failed");
        expect(w.fetched).toHaveLength(FONT_MAX_FAILURES);
    });

    it("받았는데 저장되지 않았으면 failed 다(서비스 워커가 담지 않은 경우)", async () => {
        const w = world({ keep: false });
        expect(await prefetchFontUrls(urls.slice(0, 3), { deps: w.deps, pauseMs: 0 })).toBe("failed");
    });

    it("멈추라는 신호가 오면 더 받지 않고 aborted 다", async () => {
        const controller = new AbortController();
        const w = world();
        const first = w.deps.fetch;
        let count = 0;
        w.deps.fetch = async (url, init) => {
            count += 1;
            if (count === 2) controller.abort();
            return first(url, init);
        };
        const result = await prefetchFontUrls(urls, {
            deps: w.deps,
            pauseMs: 0,
            concurrency: 1,
            signal: controller.signal,
        });
        expect(result).toBe("aborted");
        expect(w.fetched.length).toBeLessThan(urls.length);
    });

    it("낮은 우선순위로 받는다", async () => {
        const seen: unknown[] = [];
        const deps: FontDeps = {
            match: async () => ({}),
            fetch: vi.fn(async (_url: string, init?: RequestInit) => {
                seen.push((init as { priority?: string } | undefined)?.priority);
                return new Response("x");
            }),
        };
        await prefetchFontUrls([media("a")], { deps, pauseMs: 0 });
        expect(seen).toEqual(["low"]);
    });

    it("받을 것이 없으면 아무것도 받지 않고 done 이다", async () => {
        const w = world();
        expect(await prefetchFontUrls([], { deps: w.deps, pauseMs: 0 })).toBe("done");
        expect(w.fetched).toEqual([]);
    });
});
