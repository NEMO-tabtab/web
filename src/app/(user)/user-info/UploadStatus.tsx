"use client";

import { useSyncExternalStore } from "react";

import { Button, Text } from "@/components/common";
import type { Session } from "@/lib/auth/session";
import { usePendingUploadCount } from "@/lib/db/hooks";
import { saveConsent } from "@/lib/sync/consent";
import { idleUploadState, readUploadState, startUpload, subscribeUploadState } from "@/lib/sync/uploadState";

/** 이 계정에 올리는 상태 한 줄과, 남은 기록이 있으면 올리기 버튼 */
export function UploadStatus({ session }: { session: Session }) {
    const pending = usePendingUploadCount();
    const state = useSyncExternalStore(subscribeUploadState, readUploadState, idleUploadState);
    const mine = state.phase !== "idle" && state.userIdx === session.user.userIdx ? state : null;

    if (mine?.phase === "uploading") {
        return (
            <Text size="xs" tone="muted" className="mt-0.5" role="status">
                계정에 올리는 중이에요 ({mine.uploaded}/{mine.total})
            </Text>
        );
    }
    if (pending === undefined) return null;
    if (pending === 0) {
        return (
            <Text size="xs" tone="muted" className="mt-0.5" role="status">
                새로 올릴 기록이 없어요.
            </Text>
        );
    }

    const failed = mine !== null && mine.uploaded < mine.total;

    return (
        <div className="mt-0.5 space-y-2">
            <Text size="xs" tone="muted" role="status">
                {failed
                    ? `기록 ${pending}개를 올리지 못했어요. 잠시 뒤 다시 시도해 주세요.`
                    : `아직 올리지 않은 기록이 ${pending}개 있어요.`}
            </Text>
            <Button
                size="sm"
                variant="outline"
                onClick={() => {
                    const { userIdx } = session.user;

                    if (userIdx === null) {
                        alert("회원번호를 확인할 수 없습니다.");
                        return;
                    }

                    saveConsent(userIdx, "yes");
                    void startUpload(session);
                }}
            >
                계정에 올리기
            </Button>
        </div>
    );
}
