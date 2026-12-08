"use client";

import { useSyncExternalStore } from "react";

import { DEFAULT_HINT_MODE, readHintMode, subscribeHintMode, type HintMode } from "@/lib/hints";

/**
 * 지금의 설명 보이기 모드. 서버에서 그릴 때와 처음 그릴 때는 '전체'로 그리고, 기기의 값은 그린 뒤에 읽는다 —
 * 그래야 서버가 그린 화면과 어긋나지 않는다(React 가 처음 그린 뒤 기기의 값으로 다시 그린다).
 */
export function useHintMode(): HintMode {
    return useSyncExternalStore(subscribeHintMode, readHintMode, () => DEFAULT_HINT_MODE);
}
