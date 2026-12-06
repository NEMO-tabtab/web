"use client";

import { useEffect } from "react";

import { getConnection } from "@/lib/models/env";
import { startBackgroundPrefetch } from "@/lib/models/background";

/** 앱을 연 뒤 이만큼 지나고 한가해지면 시작한다 — 첫 화면과 글꼴이 먼저 받아지게 */
const START_DELAY_MS = 8000;

/**
 * 모델을 백그라운드로 받아 둔다(#340). 화면에는 아무것도 그리지 않는다.
 * Wi-Fi 일 때만, 데이터 절약 모드가 아닐 때만 받는다(src/lib/models/policy.ts).
 * 연결이 Wi-Fi 로 바뀌거나 오프라인에서 돌아오면 다시 살펴본다.
 */
export default function ModelPrefetcher() {
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const kick = () => {
            if (signal.aborted || document.visibilityState !== "visible") return;
            void startBackgroundPrefetch(signal);
        };
        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                if (typeof requestIdleCallback === "function") requestIdleCallback(kick, { timeout: 10000 });
                else kick();
            }, START_DELAY_MS);
        };

        schedule();
        const connection = getConnection();
        connection?.addEventListener("change", schedule);
        window.addEventListener("online", schedule);
        document.addEventListener("visibilitychange", schedule);
        return () => {
            controller.abort();
            clearTimeout(timer);
            connection?.removeEventListener("change", schedule);
            window.removeEventListener("online", schedule);
            document.removeEventListener("visibilitychange", schedule);
        };
    }, []);

    return null;
}
