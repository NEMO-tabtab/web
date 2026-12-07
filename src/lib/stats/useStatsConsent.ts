"use client";

import { useSyncExternalStore } from "react";

import { readConsent, subscribeConsent, type StatsConsent } from "./consent";

/** 지금의 동의 상태. 서버에서 그릴 때와 처음 그릴 때는 '정하지 않음'이고 기기의 값은 그린 뒤에 읽는다 */
export function useStatsConsent(): StatsConsent {
    return useSyncExternalStore(subscribeConsent, readConsent, () => "unset" as const);
}
