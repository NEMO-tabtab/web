import type { StatsEvent } from "@/lib/stats/events";

import { apiFetch } from "./client";

/*
 * 사용 통계 보내기(#369, 결정 기록 0016, 형식은 docs/stats-api.md).
 *
 * 로그인 정보(토큰)를 붙이지 않는다 — 계정과 연결하지 않는 익명 항목이다.
 * 동의를 받고 설정이 켜진 때만 부른다(그 판단은 lib/stats 가 한다). 이 파일은 묻지 않는다.
 */

export interface StatsPayload {
    /** 동의할 때 만든 무작위 번호 */
    installId: string;
    appVersion: string;
    /** 보낸 때(ms) */
    sentAt: number;
    events: StatsEvent[];
}

/** 잠든 서버가 깨어나는 것을 기다리지 않는다 — 못 보내면 다음에 다시 보낸다 */
const STATS_TIMEOUT_MS = 15_000;

/** 서버가 받으면 끝난다. 못 받으면 ApiError 를 던진다 */
export async function postStatsEvents(payload: StatsPayload): Promise<void> {
    await apiFetch({ method: "POST", path: "/api/stats/events", json: payload, timeoutMs: STATS_TIMEOUT_MS });
}
