"use client";

import { useEffect } from "react";

import { Button } from "@/components/common";
import { dismissLeaveNotice } from "@/lib/auth/leaveNotice";
import { useLeaveNotice } from "@/lib/auth/useLeaveNotice";
import { useSession } from "@/lib/auth/useSession";

/**
 * 방금 탈퇴를 마쳤을 때만 보인다(#317). 탈퇴하면 이 기기의 로그인 상태가 지워져 탈퇴 창이 사라지므로,
 * 끝났다는 것과 남는 것을 이 안내가 이어서 알린다. 다시 로그인하면 사라진다.
 */
export function LeaveDoneNotice() {
    const session = useSession();
    const shown = useLeaveNotice();

    // 다시 로그인했으면 지난 탈퇴 안내는 거둔다 — 나중에 로그아웃했을 때 다시 뜨지 않게
    useEffect(() => {
        if (session) dismissLeaveNotice();
    }, [session]);

    if (!shown || session) return null;

    return (
        <div role="status" className="sticker space-y-2 rounded-nemo bg-paper px-4 py-3">
            <p className="text-sm font-bold">탈퇴를 마쳤어요.</p>
            <p className="text-sm">
                계정은 30일 뒤에 지워지고, 그동안 이 아이디로는 로그인할 수 없어요. 이 기기에 기록한 물건과 사진은
                그대로 있어요.
            </p>
            <div className="flex justify-end">
                <Button size="sm" variant="secondary" onClick={dismissLeaveNotice}>
                    확인
                </Button>
            </div>
        </div>
    );
}
