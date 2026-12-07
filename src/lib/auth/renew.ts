import { refreshAccessToken } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";

import { endSession, readStoredSession, renewAccessToken, usableRefreshToken } from "./session";

/*
 * 로그인 이어 가기(#376) — 접근 토큰(하루)이 만료됐거나 서버가 받아 주지 않을 때, 갱신 토큰(14일)으로 새 토큰을 받는다.
 *
 * - renewed     : 새 접근 토큰으로 바꿨다. 로그인이 이어진다
 * - ended       : 이어 갈 수 없다(14일이 지났거나, 갱신 토큰이 없는 예전 로그인이거나, 서버가 거절). 로그아웃시키고 이유를 남겼다
 * - unavailable : 서버에 닿지 못했다(오프라인·잠든 서버). 로그인 상태는 그대로 두고 다음에 다시 해 본다
 * - none        : 저장된 로그인이 없다. 할 일이 없다
 *
 * 기기에 담은 기록은 어느 경우에도 건드리지 않는다.
 */
export type RenewResult = "renewed" | "ended" | "unavailable" | "none";

/** 서버가 갱신 토큰을 받아 주지 않았다 — 만료·위조·탈퇴. 네트워크·시간 초과·서버 오류와 다르다 */
function isRefreshRejected(error: unknown): boolean {
    if (!(error instanceof ApiError)) return false;
    if (error.kind === "envelope") return true;
    return error.kind === "http" && [400, 401, 403].includes(error.status ?? 0);
}

// 같은 탭에서 여러 곳이 동시에 갱신을 부르면 한 번만 보낸다
let inflight: Promise<RenewResult> | null = null;

async function renew(now: number): Promise<RenewResult> {
    const stored = readStoredSession();
    if (!stored) return "none";

    const refreshToken = usableRefreshToken(stored, now);
    if (!refreshToken) {
        endSession();
        return "ended";
    }

    try {
        const token = await refreshAccessToken(refreshToken);
        // 기다리는 사이에 로그아웃했거나 다른 계정으로 로그인했으면 새 토큰을 적지 않는다
        const current = readStoredSession();
        if (!current || current.user.userIdx !== stored.user.userIdx) return "none";
        return renewAccessToken(token) ? "renewed" : "unavailable";
    } catch (error) {
        if (isRefreshRejected(error)) {
            const current = readStoredSession();
            // 기다리는 사이에 다른 계정으로 로그인했으면 그 로그인을 건드리지 않는다
            if (!current || current.user.userIdx !== stored.user.userIdx) return "none";
            endSession();
            return "ended";
        }
        return "unavailable";
    }
}

export function renewSession(now: number = Date.now()): Promise<RenewResult> {
    inflight ??= renew(now).finally(() => {
        inflight = null;
    });
    return inflight;
}
