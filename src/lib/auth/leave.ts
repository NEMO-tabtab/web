import { describeApiError, isAnswerLost, type ApiErrorNotice } from "@/lib/api/errors";
import { exitAccount, type ExitReasonCode } from "@/lib/api/exit";
import { wakeServer } from "@/lib/api/wake";

import { showLeaveNotice } from "./leaveNotice";
import { clearSession, type Session } from "./session";

/*
 * 회원 탈퇴(#317).
 *
 * - 잠든 서버가 깨는 데 2분 가까이 걸리므로(#307) 먼저 깨운다. 깨우지 못하면 탈퇴 요청은 보내지 않는다
 * - 서버가 받아들인 뒤에만 이 기기의 로그인 상태를 지운다. 실패하면 로그인한 채로 둔다
 * - 이 기기에 기록한 물건과 사진은 건드리지 않는다(P1). 지워지는 것은 계정(서버)뿐이다
 * - 요청을 보냈는데 답을 받지 못하면 처리됐는지 모른다. 그때는 "됐다/안 됐다"로 말하지 않는다
 */

export type LeaveResult =
    /** 탈퇴를 마쳤고 이 기기는 로그아웃됐다 */
    | { status: "done" }
    /** 서버가 처리하지 않았거나 요청 전에 중단됐다. 로그인은 유지하고 재시도 여부는 notice.retryable로 판단한다. */
    | { status: "failed"; notice: ApiErrorNotice }
    /** 요청을 보냈지만 답을 받지 못했다 — 처리됐는지 모른다 */
    | { status: "unknown"; notice: ApiErrorNotice };

/** 처리됐는지 모를 때의 안내. 탈퇴한 아이디는 로그인할 수 없으므로 로그인해 보면 알 수 있다 */
export const LEAVE_UNKNOWN_MESSAGE =
    "탈퇴가 끝났는지 확인하지 못했어요. 로그아웃한 뒤 같은 아이디로 로그인해 보세요. 로그인이 안 되면 탈퇴가 끝난 거예요. 로그인이 되면 잠시 뒤에 다시 시도해 주세요.";

export interface LeaveOptions {
    session: Session;
    reason: ExitReasonCode;
}

export async function leaveAccount({ session, reason }: LeaveOptions): Promise<LeaveResult> {
    // 소셜 로그인 응답에 서비스 회원번호가 없으면 서버를 깨우기 전에 중단한다.
    const { userIdx } = session.user;
    if (typeof userIdx !== "number" || !Number.isSafeInteger(userIdx)) {
        return {
            status: "failed",
            notice: {
                message: "회원번호를 확인할 수 없어 탈퇴 요청을 보내지 않았어요.",
                retryable: false,
            },
        };
    }

    try {
        await wakeServer();
    } catch (error) {
        return { status: "failed", notice: describeApiError(error) };
    }

    try {
        await exitAccount({ userIdx, exitReason: reason, token: session.token });
    } catch (error) {
        if (isAnswerLost(error))
            return { status: "unknown", notice: { message: LEAVE_UNKNOWN_MESSAGE, retryable: true } };
        return { status: "failed", notice: describeApiError(error) };
    }

    // 안내를 먼저 적어 둔다 — 로그인 상태를 지우면 탈퇴 창이 사라지므로 끝났다는 말은 다른 곳에서 보인다
    showLeaveNotice();
    clearSession();
    return { status: "done" };
}
