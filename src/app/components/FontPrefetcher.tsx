"use client";

import { useEffect } from "react";

import { startFontPrefetch } from "@/lib/fonts/background";
import { getConnection } from "@/lib/models/env";

/** 화면을 다 불러온 뒤 이만큼 지나고 한가해지면 시작한다 — 첫 화면과 쓰는 글자의 조각이 먼저 받아지게 */
const START_DELAY_MS = 5000;

/**
 * 개구 한글 글꼴 조각을 모두 받아 둔다(#457). 화면에는 아무것도 그리지 않는다.
 * 인터넷이 없는 곳에서 처음 보는 글자도 개구로 그려지게 하려는 것이다. Wi-Fi 일 때만, 데이터 절약 모드가 아닐 때만 받는다
 * (src/lib/models/policy.ts, 모델 미리 받기 ModelPrefetcher 와 같은 규칙). 시작하는 방식도 ModelPrefetcher 를 따른다.
 */
export default function FontPrefetcher() {
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const kick = () => {
            // 아직 다 불러오지 않았으면 load 가 끝난 뒤 다시 시작한다
            if (signal.aborted || document.readyState !== "complete" || document.visibilityState !== "visible") return;
            void startFontPrefetch(signal);
        };
        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                if (typeof requestIdleCallback === "function") requestIdleCallback(kick, { timeout: 10000 });
                else kick();
            }, START_DELAY_MS);
        };

        if (document.readyState === "complete") schedule();
        window.addEventListener("load", schedule);
        const connection = getConnection();
        connection?.addEventListener("change", schedule);
        window.addEventListener("online", schedule);
        document.addEventListener("visibilitychange", schedule);
        return () => {
            controller.abort();
            clearTimeout(timer);
            window.removeEventListener("load", schedule);
            connection?.removeEventListener("change", schedule);
            window.removeEventListener("online", schedule);
            document.removeEventListener("visibilitychange", schedule);
        };
    }, []);

    return null;
}
