import { localDay } from "@/lib/quickAdd";

import { bucketOf, type StatsProps } from "./events";
import { readConsent, type KeyValueStore } from "./consent";

/*
 * 하루에 한 번 남기는 항목(#371, 결정 기록 0016): 앱을 열었다는 것(`app_open`)과 물건 수 구간(`snapshot`).
 * 기기와 서버에 닿는 것은 밖에서 받아 브라우저 없이 시험할 수 있다. 실제로 이어 붙이는 곳은 StatsBeacon.
 */

/** 오늘 이미 남겼는지 적어 두는 기기의 키. 값은 YYYY-MM-DD */
export const DAILY_KEY = "nemo:stats-day";

export type DisplayMode = "twa" | "standalone" | "browser";

/**
 * 어떻게 열었는가. 안드로이드 앱(TWA)은 `android-app://` 에서 왔다고 알려 오고(참조 주소), 홈 화면에 추가한
 * 앱은 단독 창으로 열리며, 그 밖은 브라우저다. 앱을 열 때 한 번만 본다 — 앱 안에서 화면을 옮기면 참조 주소가 바뀐다.
 */
export function detectDisplay(env: { referrer: string; standalone: boolean }): DisplayMode {
    if (env.referrer.startsWith("android-app://")) return "twa";
    return env.standalone ? "standalone" : "browser";
}

export interface DailyDeps {
    store: KeyValueStore | null;
    track: <N extends "app_open" | "snapshot">(name: N, props: StatsProps<N>) => void;
    now: () => Date;
    display: DisplayMode;
    appVersion: string;
    /** 기록 전체의 개수. 이름·값은 읽지 않고 세기만 한다 */
    counts: () => Promise<{ products: number; listed: number }>;
}

/**
 * 오늘 아직 안 남겼고 통계에 동의했으면 두 항목을 남긴다. 남겼으면 true.
 * 개수를 세지 못하면 아무것도 남기지 않고 오늘 표시도 하지 않는다 — 다음에 다시 시도한다.
 */
export async function trackDaily(deps: DailyDeps): Promise<boolean> {
    const { store } = deps;
    if (!store || readConsent(store) !== "granted") return false;
    const today = localDay(deps.now());
    try {
        if (store.getItem(DAILY_KEY) === today) return false;
    } catch {
        return false;
    }

    let counts: { products: number; listed: number };
    try {
        counts = await deps.counts();
    } catch {
        return false;
    }

    deps.track("app_open", { display: deps.display, version: deps.appVersion });
    deps.track("snapshot", { products: bucketOf(counts.products), listed: bucketOf(counts.listed) });
    try {
        store.setItem(DAILY_KEY, today);
    } catch {
        // 오늘 표시를 못 남겨도 이번에는 보냈다. 다음에 한 번 더 남을 수 있을 뿐이다
    }
    return true;
}
