"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

import { ExitAccountDialog } from "@/components/account/ExitAccountDialog";
import { LeaveDoneNotice } from "@/components/account/LeaveDoneNotice";
import { Button } from "@/components/common";
import { useLeaveNotice } from "@/lib/auth/useLeaveNotice";
import { useSession } from "@/lib/auth/useSession";

/**
 * 계정 삭제 안내 화면의 행동 칸(#317). 로그인한 사람은 여기서 바로 탈퇴하고, 아닌 사람은 로그인으로 보낸다.
 * 탈퇴를 마치면 로그인 상태가 지워지므로 끝났다는 안내(LeaveDoneNotice)가 이 자리를 대신한다.
 */
export function DeletionPanel() {
    const session = useSession();
    const justLeft = useLeaveNotice();
    const [isOpen, setIsOpen] = useState(false);
    const close = useCallback(() => setIsOpen(false), []);

    if (justLeft) return <LeaveDoneNotice />;

    if (!session) {
        return (
            <div className="sticker space-y-1 rounded-nemo bg-paper px-4 py-4">
                <p className="text-sm font-bold">탈퇴하려면 먼저 로그인해 주세요.</p>
                <p className="text-sm">
                    <Link href="/login" className="hit-44 font-bold text-ink underline underline-offset-4">
                        로그인하러 가기
                    </Link>
                    <span className="text-ink-soft"> — 로그인한 뒤 이 화면으로 다시 오면 바로 탈퇴할 수 있어요.</span>
                </p>
            </div>
        );
    }

    return (
        <div className="sticker space-y-3 rounded-nemo bg-paper px-4 py-4">
            <p className="text-sm">
                <b className="break-all">{session.user.loginId}</b> 계정으로 로그인돼 있어요.
            </p>
            <Button variant="danger" onClick={() => setIsOpen(true)}>
                회원 탈퇴
            </Button>
            <ExitAccountDialog open={isOpen} session={session} onClose={close} />
        </div>
    );
}
