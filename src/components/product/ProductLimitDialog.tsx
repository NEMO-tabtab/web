"use client";

import Link from "next/link";

import { Button, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { NemoFace } from "@/components/NemoFace";
import { ANONYMOUS_PRODUCT_LIMIT, EXTENDED_PRODUCT_LIMIT } from "@/lib/quota/productLimit";

export interface ProductLimitDialogProps {
    open: boolean;
    /** 막힌 한도(10 또는 30). 10이면 고마움을 전하고 늘려 주고, 30이면 로그인을 권한다 */
    limit: number;
    /** '계속 담기' — 한도를 30개로 늘리고 하려던 저장을 이어서 한다 */
    onContinue: () => void;
    onClose: () => void;
}

/**
 * 로그인하지 않고 한도에 닿았을 때의 창(#482). 처음 닿을 때(10개)는 막지 않고 고마움과 함께 30개까지 늘려 준다.
 * 늘려 받은 뒤 30개에 닿으면 더 늘리지 않고 로그인을 권한다. 탓하지 않고, 담아 둔 물건은 그대로라는 것을 먼저 알린다(U7).
 */
export function ProductLimitDialog({ open, limit, onContinue, onClose }: ProductLimitDialogProps) {
    const extendable = limit < EXTENDED_PRODUCT_LIMIT;

    if (extendable) {
        return (
            <Modal
                open={open}
                onClose={onClose}
                title="네모를 잘 써 주셔서 고마워요"
                footer={
                    <>
                        <Link
                            href="/login"
                            className="hit-44 sticker sticker-press bg-paper inline-flex h-10 items-center rounded-full px-4 text-sm font-bold"
                        >
                            로그인하기
                        </Link>
                        <Button onClick={onContinue}>계속 담기</Button>
                    </>
                }
            >
                <div className="flex items-start gap-3">
                    <span className="shrink-0 leading-none">
                        <NemoFace size={56} />
                    </span>
                    <div className="min-w-0 space-y-2">
                        <Text size="sm">
                            로그인하지 않고 담을 수 있는 물건은 {ANONYMOUS_PRODUCT_LIMIT}개까지예요. 그동안 잘 써 주신 마음에{" "}
                            <strong>총 {EXTENDED_PRODUCT_LIMIT}개까지</strong> 담을 수 있게 늘려 드릴게요.
                        </Text>
                        <Text size="sm" tone="muted">
                            사실, 로그인하면 제한 없이 담을 수 있어요!
                        </Text>
                    </div>
                </div>
            </Modal>
        );
    }

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={`물건을 ${limit}개 다 담았어요`}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        닫기
                    </Button>
                    <Link
                        href="/login"
                        className="hit-44 sticker sticker-press bg-ink text-paper inline-flex h-10 items-center rounded-full px-4 text-sm font-bold"
                    >
                        로그인하기
                    </Link>
                </>
            }
        >
            <div className="space-y-2">
                <Text size="sm">담아 둔 물건은 그대로 있어요.</Text>
                <Text size="sm" tone="muted">
                    로그인하면 제한 없이 이어서 담을 수 있어요!
                </Text>
            </div>
        </Modal>
    );
}
