"use client";

import { useEffect } from "react";

import { renewSession } from "@/lib/auth/renew";
import { readSession, readStoredSession } from "@/lib/auth/session";

/**
 * 로그인 이어 가기(#376) — 접근 토큰(하루)이 만료됐으면 갱신 토큰(14일)으로 새 토큰을 받는다.
 * 앱을 열 때, 그리고 오래 백그라운드에 있다가 다시 보일 때·인터넷이 다시 연결됐을 때 본다.
 * 갱신하지 못하면 로그아웃시키고 마이 화면에 이유를 남긴다. 서버에 닿지 못하면 아무것도 바꾸지 않는다.
 */
function renewIfExpired() {
    // 쓸 수 있는 로그인이 없는데 저장된 로그인이 남아 있다면 접근 토큰이 만료된 것이다
    if (readSession() === null && readStoredSession() !== null) void renewSession();
}

export default function SessionRenewer() {
    useEffect(() => {
        renewIfExpired();

        const onVisible = () => {
            if (document.visibilityState === "visible") renewIfExpired();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("online", renewIfExpired);
        return () => {
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("online", renewIfExpired);
        };
    }, []);

    return null;
}
