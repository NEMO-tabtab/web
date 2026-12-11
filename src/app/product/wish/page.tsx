"use client";

import { useState } from "react";

import { Card, EmptyState, PageHeader, PageShell, Skeleton, Text } from "@/components/common";
import { Tabs } from "@/components/common/Tabs";
import { GoodsSwitch } from "@/components/product/GoodsSwitch";
import { useProducts, useWishes } from "@/lib/db/hooks";
import { createWish } from "@/lib/db/wishes";
import { useLinkImageOn } from "@/lib/wish/linkImage";
import { filterWishes, isGot, type WishFilter } from "@/lib/wish/view";

import { WishCard } from "./_components/WishCard";
import { WishForm } from "./_components/WishForm";

/** 찜 — 아직 없지만 갖고 싶은 것(#216, #218). 기기에만 저장하고 인터넷 없이 담고 본다 */
export default function WishPage() {
    const wishes = useWishes();
    const products = useProducts();
    const showLinkImage = useLinkImageOn();
    const [filter, setFilter] = useState<WishFilter>("wanted");

    const got = wishes?.filter(isGot).length ?? 0;
    const shown = filterWishes(wishes ?? [], filter);
    const productIds = new Set((products ?? []).map((product) => product.id));

    return (
        <PageShell className="space-y-4">
            <PageHeader
                title="찜"
                action={
                    wishes && wishes.length > 0 ? (
                        <span className="font-sans text-[13px] font-bold tabular-nums text-ink-soft">
                            {wishes.length}개 중 {got}개 손에 넣음
                        </span>
                    ) : undefined
                }
            />
            <GoodsSwitch current="wish" />

            <Card>
                <WishForm
                    submitLabel="담기"
                    onSubmit={async (input, image) => {
                        await createWish(input, image ?? null);
                        // 방금 담은 것이 보이는 쪽으로 옮긴다
                        setFilter((prev) => (prev === "got" ? "wanted" : prev));
                    }}
                />
            </Card>

            {wishes === undefined ? (
                <Skeleton className="h-28 w-full" />
            ) : wishes.length === 0 ? (
                <EmptyState
                    title="아직 찜한 것이 없어요"
                    description="갖고 싶은 것의 이름만 적어도 담겨요. 사진은 없어도 괜찮아요."
                />
            ) : (
                <>
                    <Tabs<WishFilter>
                        aria-label="찜 골라 보기"
                        items={[
                            { value: "wanted", label: `아직 ${wishes.length - got}` },
                            { value: "got", label: `손에 넣음 ${got}` },
                            { value: "all", label: "전체" },
                        ]}
                        value={filter}
                        onChange={setFilter}
                    />
                    {shown.length > 0 ? (
                        <ul className="space-y-3">
                            {shown.map((wish) => (
                                <WishCard
                                    key={wish.id}
                                    wish={wish}
                                    productAlive={wish.gotProductId !== null && productIds.has(wish.gotProductId)}
                                    showLinkImage={showLinkImage}
                                />
                            ))}
                        </ul>
                    ) : (
                        <Text size="sm" tone="muted" className="py-6 text-center">
                            {filter === "got" ? "아직 손에 넣은 것이 없어요." : "남은 찜이 없어요. 모두 손에 넣었어요."}
                        </Text>
                    )}
                </>
            )}
        </PageShell>
    );
}
