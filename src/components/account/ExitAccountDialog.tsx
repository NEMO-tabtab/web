"use client";

import { useCallback, useRef, useState } from "react";

import { Button, Checkbox, RadioGroup, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { DEFAULT_EXIT_REASON, EXIT_REASONS, type ExitReasonCode } from "@/lib/api/exit";
import { leaveAccount } from "@/lib/auth/leave";
import type { Session } from "@/lib/auth/session";

/** 잠든 서버가 깨는 데 2분 가까이 걸린다 — 그동안 멈춘 것처럼 보이지 않게 알린다 */
const SLOW_AFTER_MS = 5_000;

export interface ExitAccountDialogProps {
    open: boolean;
    session: Session;
    /** 부르는 쪽은 바뀌지 않는 함수를 넘긴다 — 바뀌면 창이 칸을 눌렀을 때마다 포커스를 다시 잡는다 */
    onClose: () => void;
}

/**
 * 회원 탈퇴 확인 창(#317). 무엇이 지워지고 무엇이 남는지 알린 뒤, 안내를 확인했다고 표시해야 탈퇴할 수 있다.
 * 탈퇴를 마치면 이 기기의 로그인 상태가 지워지므로 창을 띄운 쪽이 창을 거둔다. 끝났다는 말은 LeaveDoneNotice 가 한다.
 * 서버가 안 된다고 하면 로그인한 채로 이 창에 이유를 보인다.
 */
export function ExitAccountDialog({ open, session, onClose }: ExitAccountDialogProps) {
    const [reason, setReason] = useState<ExitReasonCode | "">("");
    const [agreed, setAgreed] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [isSlow, setIsSlow] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // 창의 닫기 함수가 보내는 중인지 알아야 하는데, 상태로 읽으면 함수가 바뀌어 포커스를 다시 잡는다
    const sendingRef = useRef(false);

    const close = useCallback(() => {
        // 요청을 보내는 동안은 닫지 않는다 — 닫아도 요청은 계속 가서 결과를 알 수 없게 된다
        if (sendingRef.current) return;
        setReason("");
        setAgreed(false);
        setError(null);
        onClose();
    }, [onClose]);

    const submit = async () => {
        if (!agreed || sendingRef.current) return;

        setError(null);
        sendingRef.current = true;
        setIsSending(true);
        const slowTimer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);

        try {
            const result = await leaveAccount({ session, reason: reason || DEFAULT_EXIT_REASON });
            sendingRef.current = false;
            if (result.status === "done") close();
            else setError(result.notice.message);
        } finally {
            sendingRef.current = false;
            clearTimeout(slowTimer);
            setIsSlow(false);
            setIsSending(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={close}
            title="회원 탈퇴할까요?"
            footer={
                <>
                    <Button variant="ghost" onClick={close} disabled={isSending}>
                        취소
                    </Button>
                    <Button variant="danger" onClick={submit} disabled={!agreed} isLoading={isSending}>
                        {isSending ? "탈퇴하는 중…" : "탈퇴하기"}
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <Text size="sm">
                    <b>{session.user.loginId}</b> 계정을 탈퇴해요.
                </Text>

                <dl className="space-y-3">
                    <div>
                        <dt className="text-[13px] font-bold">지워지는 것</dt>
                        <dd className="text-sm">
                            계정은 탈퇴한 날부터 30일 뒤에 지워져요. 그 전에도 이 아이디로는 로그인할 수 없어요.
                        </dd>
                    </div>
                    <div>
                        <dt className="text-[13px] font-bold">남는 것</dt>
                        <dd className="text-sm">
                            이 기기에 기록한 물건과 사진은 지워지지 않아요. 탈퇴한 뒤에도 로그인 없이 쓸 수 있어요.
                        </dd>
                    </div>
                </dl>

                <RadioGroup
                    name="exit-reason"
                    label="떠나는 이유가 있다면 알려 주세요 (선택)"
                    orientation="vertical"
                    options={EXIT_REASONS.map((item) => ({ value: item.code, label: item.label }))}
                    value={reason}
                    onChange={(event) => setReason(event.target.value as ExitReasonCode)}
                />

                <Checkbox
                    label="안내를 확인했고, 탈퇴할게요"
                    checked={agreed}
                    onChange={(event) => setAgreed(event.target.checked)}
                    disabled={isSending}
                />

                {/* 탈퇴 실패는 특정 칸이 아니라 요청 전체의 문제라 한 번만 알린다 */}
                {error && (
                    <p role="alert" className="text-[13px] font-bold text-danger">
                        {error}
                    </p>
                )}

                {isSlow && (
                    <Text size="xs" tone="muted" role="status">
                        서버가 깨어나는 중이에요. 길면 2분쯤 걸려요.
                    </Text>
                )}
            </div>
        </Modal>
    );
}
