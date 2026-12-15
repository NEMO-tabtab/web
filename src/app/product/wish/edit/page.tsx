"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { Button, EmptyState, PageHeader, PageShell, Skeleton } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { useWish } from "@/lib/db/hooks";
import { deleteWish, updateWish } from "@/lib/db/wishes";

import { WishForm } from "../_components/WishForm";

const LIST = "/product/wish";

function EditWish() {
    const router = useRouter();
    const wish = useWish(useSearchParams().get("id"));
    const [confirming, setConfirming] = useState(false);
    // 지운 뒤 목록으로 넘어가는 사이에 "찾을 수 없어요"가 번쩍이지 않게 한다
    const [leaving, setLeaving] = useState(false);

    if (leaving) return null;

    return (
        <PageShell className="space-y-4">
            <PageHeader title="찜 고치기" backHref={LIST} />

            {wish === undefined ? (
                <Skeleton className="h-64 w-full" />
            ) : wish === null ? (
                <EmptyState
                    title="찜을 찾을 수 없어요"
                    description="이미 지웠을 수 있어요."
                    action={
                        <Link href={LIST} className="text-sm font-bold underline underline-offset-4">
                            찜 목록으로
                        </Link>
                    }
                />
            ) : (
                <>
                    <WishForm
                        key={wish.id}
                        wish={wish}
                        submitLabel="저장"
                        onSubmit={async (input, image) => {
                            await updateWish(wish.id, input, image);
                            router.push(LIST);
                        }}
                        aboveBar={
                            <Button variant="ghost" fullWidth onClick={() => setConfirming(true)}>
                                찜 지우기
                            </Button>
                        }
                    />
                    <Modal
                        open={confirming}
                        onClose={() => setConfirming(false)}
                        title="이 찜을 지울까요?"
                        footer={
                            <>
                                <Button variant="ghost" onClick={() => setConfirming(false)}>
                                    취소
                                </Button>
                                <Button
                                    variant="danger"
                                    onClick={() => {
                                        setLeaving(true);
                                        void deleteWish(wish.id).finally(() => router.replace(LIST));
                                    }}
                                >
                                    지우기
                                </Button>
                            </>
                        }
                    >
                        <p className="text-sm text-ink-soft">넣어 둔 그림도 함께 지워지고 되돌릴 수 없어요.</p>
                    </Modal>
                </>
            )}
        </PageShell>
    );
}

export default function EditWishPage() {
    // useSearchParams 는 정적 생성 화면에서 Suspense 경계가 있어야 한다
    return (
        <Suspense>
            <EditWish />
        </Suspense>
    );
}
