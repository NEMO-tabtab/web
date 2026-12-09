"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { API_CONFIGURED } from "./client";
import { describeApiError, type ApiErrorNotice } from "./errors";
import { isServerAwake, isWakeCancelled, prewarmServer, wakeServer } from "./wake";

/*
 * 서버를 부르는 화면(로그인·회원가입)이 서버가 깨어나기를 기다릴 때 쓴다(#307).
 *
 * - 화면을 열 때 서버를 깨워 둔다. 입력하는 동안 깨어나서, 보낼 때는 대개 기다릴 것이 없다
 * - 보낼 때 아직 깨는 중이면 깨어날 때까지 기다린다(`waitUntilAwake`). 기다리는 동안 `waitingSince` 가 값을 갖는다
 * - 기다리다 그만둘 수 있다(`cancel`). 깨우는 요청은 계속 가서, 나중에 다시 누르면 바로 나간다
 * - 입력한 내용은 이 훅이 건드리지 않는다. 실패해도 화면의 입력은 그대로 남는다
 */

export type WakeResult =
    /** 서버가 깨어 있다 — 요청을 보내도 된다 */
    | { status: "awake" }
    /** 사용자가 기다리기를 그만뒀다 */
    | { status: "stopped" }
    /** 깨우지 못했다 — 요청은 보내지 않았다 */
    | { status: "failed"; notice: ApiErrorNotice };

/** 150초를 기다려도 깨어나지 않았을 때의 말. 다른 실패는 `describeApiError` 가 정한 말을 쓴다 */
const WAKE_TIMED_OUT = "서버가 아직 깨어나지 못했어요. 입력한 내용은 그대로예요. 잠시 뒤 다시 시도해 주세요.";

/** 깨우지 못했을 때의 안내. 깨우기는 입력과 상관이 없으므로 어떤 실패든 잠시 뒤 다시 해 볼 만하다 */
export function describeWakeFailure(error: unknown): ApiErrorNotice {
    const notice = describeApiError(error, { timeout: WAKE_TIMED_OUT });
    if (notice.retryable) return notice;
    return { message: "서버를 깨우지 못했어요. 잠시 뒤 다시 시도해 주세요.", retryable: true };
}

export function useServerWake() {
    /** 서버를 기다리기 시작한 때. 기다리지 않을 때는 null */
    const [waitingSince, setWaitingSince] = useState<number | null>(null);
    const current = useRef<AbortController | null>(null);

    useEffect(() => {
        prewarmServer();
        // 화면을 떠나면 기다림만 멈춘다. 깨우는 요청은 계속 간다
        return () => current.current?.abort();
    }, []);

    const waitUntilAwake = useCallback(async (): Promise<WakeResult> => {
        if (!API_CONFIGURED || isServerAwake()) return { status: "awake" };

        const own = new AbortController();
        current.current = own;
        setWaitingSince(Date.now());
        try {
            await wakeServer({ signal: own.signal });
            return { status: "awake" };
        } catch (error) {
            if (isWakeCancelled(error)) return { status: "stopped" };
            return { status: "failed", notice: describeWakeFailure(error) };
        } finally {
            if (current.current === own) current.current = null;
            setWaitingSince(null);
        }
    }, []);

    const cancel = useCallback(() => current.current?.abort(), []);

    return { waitingSince, waitUntilAwake, cancel };
}
