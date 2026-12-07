import { API_CONFIGURED, API_MOCK_ENABLED } from "@/lib/api/client";
import { postStatsEvents } from "@/lib/api/stats";

import { createStats } from "./client";
import { browserStore } from "./consent";

/*
 * 앱이 쓰는 통계 입구(#369, 결정 기록 0016). 화면은 `track` 만 부른다.
 *
 * 만들고 꺼 둔다 — 서버가 받는 곳을 만들고 켜기 전에 필요한 것을 마치기 전에는 `NEXT_PUBLIC_STATS_ENABLED`를
 * 넣지 않는다. 꺼져 있으면 이 파일은 아무것도 하지 않는다. 모의 서버 모드에서도 보내지 않는다.
 */

/** 통계를 모으고 보내는 설정이 켜져 있는가. 꺼져 있으면 동의를 묻지도 않는다 */
export const STATS_ENABLED = process.env.NEXT_PUBLIC_STATS_ENABLED === "true" && API_CONFIGURED && !API_MOCK_ENABLED;

const stats = createStats({
    enabled: STATS_ENABLED,
    store: browserStore,
    send: postStatsEvents,
    now: Date.now,
    appVersion: (process.env.NEXT_PUBLIC_APP_VERSION ?? "0").slice(0, 12),
    schedule: (run, ms) => {
        setTimeout(run, ms);
    },
});

export const track = stats.track;
export const flushStats = stats.flush;

let listening = false;

/**
 * 앱을 열 때 한 번 부른다. 열 때와, 앱이 가려질 때, 인터넷이 다시 연결될 때 쌓인 것을 보내 본다.
 * 앱이 가려지는 때에 못 보내도 괜찮다 — 기기에 남아 다음에 보낸다.
 */
export function startStatsFlushing(): void {
    if (!STATS_ENABLED || listening || typeof window === "undefined") return;
    listening = true;
    const flush = () => void flushStats();
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
    window.addEventListener("pagehide", flush);
    window.addEventListener("online", flush);
    setTimeout(flush, 3_000);
}
