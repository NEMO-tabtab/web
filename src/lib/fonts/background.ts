import { readEnv, waitForWorker } from "../models/env";
import { decidePrefetch, shouldRetry } from "../models/policy";

import {
    browserFontDeps,
    collectFontUrls,
    missingFontUrls,
    prefetchFontUrls,
    readFontFaces,
    type FontDeps,
    type FontFaceInfo,
} from "./prefetch";

/*
 * 앱을 쓰다 한가할 때 개구 한글 글꼴 조각을 모두 받아 둔다(#457). 인터넷이 없는 곳에서 처음 보는 글자가 나와도
 * 늘 개구로 보이게 하려는 것이다. 받아도 되는지는 모델 미리 받기와 같은 규칙(src/lib/models/policy.ts)이 가린다:
 * Wi-Fi 일 때만, 데이터 절약 모드가 아닐 때만, 연결 종류를 모르면 받지 않는다.
 * 한 번에 하나만 돈다. 실패하면 6시간 동안은 다시 시도하지 않는다. 받은 것은 남아서 다음에는 모자란 조각만 받는다.
 */

/** 개구의 한글 조각이 붙은 글꼴 이름(next/font 가 `__Gaegu_…` 로 붙인다) */
const GAEGU = /gaegu/i;
/** 조각 하나의 크기를 가늠한 값(전체 약 660KB ÷ 89조각 ≈ 7.5KB, 넉넉히) — 저장 공간을 따질 때 쓴다 */
const AVERAGE_BYTES = 12 * 1024;
/** 글꼴은 작아서 모델(150MB)만큼 비워 두라고 하지 않는다 */
export const FONT_MIN_FREE_BYTES = 30 * 1024 * 1024;

const ATTEMPT_KEY = "nemo:font-prefetch:attempt";

function lastAttempt(): number | null {
    try {
        const value = Number(localStorage.getItem(ATTEMPT_KEY));
        return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
        return null;
    }
}

function setAttempt(at: number | null) {
    try {
        if (at === null) localStorage.removeItem(ATTEMPT_KEY);
        else localStorage.setItem(ATTEMPT_KEY, String(at));
    } catch {
        // 저장소를 못 쓰면 다음에 또 시도할 뿐이다
    }
}

/** 글꼴 규칙과 주소의 출처를 바꿔 끼울 수 있게 한 것(테스트용). 기본은 이 문서의 것 */
export interface FontSources {
    faces: () => FontFaceInfo[];
    origin: string;
    deps: FontDeps;
}

const browserSources = (): FontSources => ({
    faces: () => readFontFaces(Array.from(document.styleSheets) as unknown as { cssRules: ArrayLike<unknown> }[]),
    origin: location.origin,
    deps: browserFontDeps(),
});

async function run(signal: AbortSignal, sources: FontSources): Promise<void> {
    if (signal.aborted) return;
    // 글꼴 규칙이 없거나(개발 서버는 글꼴을 다른 주소로 낸다) 개구 조각이 없으면 할 일이 없다
    const urls = collectFontUrls(sources.faces(), { family: GAEGU, origin: sources.origin });
    if (urls.length === 0) return;

    const missing = await missingFontUrls(urls, sources.deps);
    if (missing.length === 0) {
        setAttempt(null);
        return;
    }
    if (!shouldRetry(lastAttempt(), Date.now())) return;
    if (!(await waitForWorker(signal))) return;
    const decision = decidePrefetch(await readEnv(), missing.length * AVERAGE_BYTES, {
        minFreeBytes: FONT_MIN_FREE_BYTES,
    });
    if (!decision.run) return;

    setAttempt(Date.now());
    const result = await prefetchFontUrls(missing, { signal, deps: sources.deps });
    // 화면을 벗어나서 멈춘 것은 실패로 치지 않는다 — 다음에 바로 다시 해 본다
    if (result !== "failed") setAttempt(null);
}

let current: { promise: Promise<void>; signal: AbortSignal } | null = null;

/**
 * 받을 조각이 있고 받아도 되면 받는다. 이미 돌고 있으면 그것이 끝나기를 기다린다.
 * 돌던 것이 멈추라는 신호를 받은 뒤(화면을 벗어남)에 부르면 그것이 정리된 다음에 새로 시작한다.
 */
export function startFontPrefetch(signal: AbortSignal, sources?: FontSources): Promise<void> {
    if (current && !current.signal.aborted) return current.promise;
    const previous = current?.promise ?? Promise.resolve();
    const promise: Promise<void> = previous
        .then(() => run(signal, sources ?? browserSources()))
        .finally(() => {
            if (current?.promise === promise) current = null;
        });
    current = { promise, signal };
    return promise;
}
