import { apiFetch } from "./client";

/*
 * 회원 탈퇴 호출(#317) — `POST /api/user/exit`.
 *
 * 서버는 계정을 탈퇴 상태로 바꾸고, 탈퇴한 날부터 30일이 지나면 계정을 지운다.
 * 탈퇴한 아이디로는 그동안 로그인할 수 없다. 잠든 서버를 먼저 깨우는 일은 부르는 쪽(lib/auth/leave)이 한다.
 */

/** 탈퇴 사유 — 서버의 코드(명세의 exitReason 설명)와 화면에 보이는 말 */
export const EXIT_REASONS = [
    { code: "0001", label: "서비스를 더 쓰지 않아요" },
    { code: "0002", label: "개인정보가 걱정돼요" },
    { code: "0003", label: "자주 쓰지 않아요" },
    { code: "0004", label: "서비스가 마음에 들지 않아요" },
    { code: "0005", label: "그 밖의 이유예요" },
] as const;

export type ExitReasonCode = (typeof EXIT_REASONS)[number]["code"];

/** 사유를 고르지 않았을 때 보내는 코드 (기타) */
export const DEFAULT_EXIT_REASON: ExitReasonCode = "0005";

export interface ExitRequest {
    userIdx: number;
    exitReason: ExitReasonCode;
    /** 로그인한 본인의 요청으로만 보낸다(R3) */
    token: string;
}

/** 탈퇴 요청 하나. 서버가 받으면 끝나고, 못 받으면 ApiError 를 던진다 */
export async function exitAccount({ userIdx, exitReason, token }: ExitRequest): Promise<void> {
    await apiFetch({ method: "POST", path: "/api/user/exit", json: { userIdx, exitReason }, token });
}
