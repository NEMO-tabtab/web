/*
 * 개구 한글 글꼴 조각을 미리 받아 두는 일(#457).
 *
 * 개구의 한글은 글자 범위(unicode-range)로 89조각이라, 화면에 쓰인 글자의 조각만 받는다(src/app/layout.tsx, #389).
 * 그러면 인터넷이 없는 곳에서 한 번도 본 적 없는 글자가 나올 때 그 글자만 기기 기본 글꼴로 그려진다.
 * 그래서 한가할 때 모든 조각을 받아 둔다. 받기는 화면에서 `fetch` 만 하면 된다 — 서비스 워커의 캐시 규칙(sw.ts 의
 * `next-font-assets`)이 같은 주소의 응답을 저장한다(모델 미리 받기 src/lib/models/prefetch.ts 와 같은 방식).
 *
 * 이 파일은 화면(브라우저)과 떼어 둔 순수한 계산과 받기만 담는다. 언제 받아도 되는지는 src/lib/models/policy.ts,
 * 어디서 시작하는지는 background.ts 가 맡는다.
 */

/** 글꼴 규칙(`@font-face`) 하나에서 읽은 값 */
export interface FontFaceInfo {
    /** `font-family` 의 글 — next/font 가 붙인 이름이라 `__Gaegu_1a2b3c` 꼴이다 */
    family: string;
    /** `src` 의 글 — `url(/_next/static/media/….woff2) format("woff2")` */
    src: string;
}

/** CSS 의 `src` 값에서 웹폰트(woff2) 주소를 뽑는다. `local()` 이나 다른 형식은 건너뛴다 */
export function fontUrlsFromSrc(src: string): string[] {
    const urls: string[] = [];
    for (const match of src.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^)\s]+))\s*\)/gi)) {
        const url = match[1] ?? match[2] ?? match[3];
        if (url && /\.woff2(?:[?#].*)?$/i.test(url)) urls.push(url);
    }
    return urls;
}

/** next/font 가 같은 사이트에 내보낸 글꼴 파일인가 */
const MEDIA_PATH = /^\/_next\/static\/media\/[^/]+\.woff2$/i;

/**
 * 규칙 목록에서 이 글꼴의 조각 주소를 규칙 순서대로, 겹치지 않게 모은다.
 * 같은 사이트의 `/_next/static/media/` 파일만 받는다 — 서비스 워커가 담는 것이 그 주소뿐이고, 다른 사이트의 글꼴은 받을 까닭이 없다.
 * 글꼴 규칙은 자주 쓰는 글자의 조각이 앞에 있다. 받다가 멈추더라도 앞의 조각이 먼저 담기게 순서를 지킨다.
 */
export function collectFontUrls(faces: readonly FontFaceInfo[], options: { family: RegExp; origin: string }): string[] {
    const seen = new Set<string>();
    const urls: string[] = [];
    for (const face of faces) {
        if (!options.family.test(face.family)) continue;
        for (const raw of fontUrlsFromSrc(face.src)) {
            let url: URL;
            try {
                url = new URL(raw, options.origin);
            } catch {
                continue;
            }
            if (url.origin !== options.origin || !MEDIA_PATH.test(url.pathname)) continue;
            const href = url.href;
            if (seen.has(href)) continue;
            seen.add(href);
            urls.push(href);
        }
    }
    return urls;
}

/** 문서의 스타일시트에서 글꼴 규칙을 읽는다. 다른 사이트의 스타일시트처럼 읽을 수 없는 것은 건너뛴다 */
export function readFontFaces(sheets: ArrayLike<{ cssRules: ArrayLike<unknown> }>): FontFaceInfo[] {
    const FONT_FACE_RULE = 5; // CSSRule.FONT_FACE_RULE
    const faces: FontFaceInfo[] = [];
    const visit = (rules: ArrayLike<unknown>) => {
        for (const item of Array.from(rules)) {
            const rule = item as {
                type?: number;
                style?: { getPropertyValue(name: string): string };
                cssRules?: ArrayLike<unknown>;
            };
            if (rule.type === FONT_FACE_RULE && rule.style) {
                faces.push({
                    family: rule.style.getPropertyValue("font-family"),
                    src: rule.style.getPropertyValue("src"),
                });
            } else if (rule.cssRules) {
                // @media·@supports·@layer 안에 든 규칙
                visit(rule.cssRules);
            }
        }
    };
    for (const sheet of Array.from(sheets)) {
        try {
            visit(sheet.cssRules);
        } catch {
            // 다른 사이트의 스타일시트는 규칙을 읽을 수 없다
        }
    }
    return faces;
}

/** 브라우저의 캐시와 받기를 바꿔 끼울 수 있게 한 것(테스트용). 기본은 브라우저의 것 */
export interface FontDeps {
    /** 모든 캐시에서 주소를 찾는다 */
    match: (url: string) => Promise<unknown>;
    fetch: (url: string, init?: RequestInit) => Promise<Response>;
}

export const browserFontDeps = (): FontDeps => ({
    match: (url) => caches.match(url),
    fetch: (url, init) => fetch(url, init),
});

/** 아직 기기에 없는 조각만 남긴다. 캐시를 읽다 실패하면 모두 없는 것으로 본다 */
export async function missingFontUrls(urls: readonly string[], deps: Pick<FontDeps, "match">): Promise<string[]> {
    const found = await Promise.all(
        urls.map(async (url) => {
            try {
                return Boolean(await deps.match(url));
            } catch {
                return false;
            }
        }),
    );
    return urls.filter((_, index) => !found[index]);
}

export type FontPrefetchResult = "done" | "aborted" | "failed";

/** 한 번에 받는 조각 수와, 한 조각을 받고 쉬는 시간(ms) — 쓰는 중인 화면이 느려지지 않게 천천히 받는다 */
export const FONT_CONCURRENCY = 3;
export const FONT_PAUSE_MS = 40;
/** 이만큼 실패하면 그만둔다. 인터넷이 끊겼을 때 헛되이 두드리지 않는다 */
export const FONT_MAX_FAILURES = 3;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * 조각을 한 번에 몇 개씩 받는다. 받은 응답은 읽어서 버린다 — 저장은 서비스 워커가 한다.
 * 한 조각이 실패해도 나머지는 계속 받고(받은 것은 남는다), 실패가 `FONT_MAX_FAILURES` 번 쌓이면 그만둔다.
 * 끝나고 정말 모두 저장됐는지 확인해, 안 됐으면 failed. 화면을 벗어나 멈추면 aborted.
 */
export async function prefetchFontUrls(
    urls: readonly string[],
    options: {
        signal?: AbortSignal;
        deps?: FontDeps;
        concurrency?: number;
        pauseMs?: number;
    } = {},
): Promise<FontPrefetchResult> {
    const { signal, deps = browserFontDeps(), concurrency = FONT_CONCURRENCY, pauseMs = FONT_PAUSE_MS } = options;
    const queue = [...urls];
    let failures = 0;

    const worker = async () => {
        while (!signal?.aborted && failures < FONT_MAX_FAILURES) {
            const url = queue.shift();
            if (url === undefined) return;
            try {
                // 쓰는 중인 화면이 느려지지 않게 낮은 우선순위로 받는다
                const response = await deps.fetch(url, { signal, priority: "low" } as RequestInit);
                if (!response.ok) failures += 1;
                else await response.arrayBuffer();
            } catch {
                if (signal?.aborted) return;
                failures += 1;
            }
            if (pauseMs > 0 && queue.length > 0) await sleep(pauseMs);
        }
    };

    await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));

    if (signal?.aborted) return "aborted";
    if (failures > 0) return "failed";
    return (await missingFontUrls(urls, deps)).length === 0 ? "done" : "failed";
}
