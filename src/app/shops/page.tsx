"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Button, Chip, EmptyState, ErrorState, PageHeader, PageShell, Skeleton } from "@/components/common";
import { ScrollRow } from "@/components/common/ScrollRow";
import { ShopListItem } from "@/components/shop/ShopListItem";
import { ShopMap } from "@/components/shop/ShopMap";
import { groupShopsByArea } from "@/lib/shops/areas";
import { sellsKuji } from "@/lib/shops/intro";
import { ShopDataError, loadShops } from "@/lib/shops/load";
import type { Shop } from "@/lib/shops/schema";

type State = { status: "loading" } | { status: "ready"; shops: Shop[] } | { status: "error"; offline: boolean };

const viewHref = (shopId: string) => `/shops/view?id=${encodeURIComponent(shopId)}`;

/**
 * 굿즈샵 지도 — 가챠 기기가 있는 굿즈샵을 도시별로 지도와 목록으로 보여 준다(#566).
 * 목록은 늘 함께 보여 준다. 지도를 쓸 수 없을 때(오프라인 등)도, 지도를 만지기 어려운 사람도 같은 곳에 닿는다.
 * 도시를 나누는 까닭: 서울과 후쿠오카의 가게를 한 지도에 다 담으면 가게 이름표를 알아볼 수 없을 만큼 멀어진다.
 */
export default function ShopsPage() {
    const router = useRouter();
    const [state, setState] = useState<State>({ status: "loading" });
    /** 고른 도시. 아직 고르지 않았으면 첫 도시(서울) */
    const [areaId, setAreaId] = useState<string | null>(null);
    const [kujiOnly, setKujiOnly] = useState(false);

    const load = useCallback(() => {
        setState({ status: "loading" });
        loadShops()
            .then((shops) => setState({ status: "ready", shops }))
            .catch((error: unknown) =>
                setState({ status: "error", offline: error instanceof ShopDataError && error.kind === "network" }),
            );
    }, []);

    useEffect(load, [load]);

    // 지도가 다시 그려지지 않도록 바뀌지 않는 함수를 넘긴다
    const openShop = useCallback((shopId: string) => router.push(viewHref(shopId)), [router]);

    const groups = useMemo(() => (state.status === "ready" ? groupShopsByArea(state.shops) : []), [state]);
    const area = groups.find((group) => group.id === areaId) ?? groups[0];
    const kujiCount = area ? area.shops.filter(sellsKuji).length : 0;
    // 쿠지를 파는 곳이 없는 도시에서는 칩이 없으므로 거르지도 않는다
    const filtering = kujiOnly && kujiCount > 0;
    // 지도는 받은 목록이 바뀔 때만 다시 그린다 — 같은 도시·같은 거르기면 같은 배열을 넘긴다
    const visible = useMemo(
        () => (area ? (filtering ? area.shops.filter(sellsKuji) : area.shops) : []),
        [area, filtering],
    );

    return (
        <PageShell>
            <PageHeader title="굿즈샵" description="가챠 기기가 있는 굿즈샵을 지도에서 찾아요." />

            <div className="mt-6">
                {state.status === "loading" && (
                    <div aria-busy="true">
                        <Skeleton className="aspect-[4/3] h-auto w-full rounded-nemo" />
                        <Skeleton className="mt-6 h-16 w-full rounded-nemo" />
                    </div>
                )}

                {state.status === "error" && (
                    <ErrorState
                        title="굿즈샵 목록을 불러오지 못했어요"
                        description={
                            state.offline
                                ? "인터넷에 연결한 뒤 다시 시도해 주세요."
                                : "굿즈샵 정보에 문제가 있어요. 잠시 후 다시 시도해 주세요."
                        }
                        action={
                            <Button variant="secondary" shape="pill" onClick={load}>
                                다시 시도
                            </Button>
                        }
                    />
                )}

                {state.status === "ready" && state.shops.length === 0 && (
                    <EmptyState
                        title="아직 등록된 굿즈샵이 없어요"
                        description="굿즈샵이 추가되면 여기 지도에서 볼 수 있어요."
                    />
                )}

                {state.status === "ready" && area && (
                    <>
                        <ScrollRow label="도시" revealKey={area.id}>
                            {groups.map((group) => (
                                <Chip
                                    key={group.id}
                                    selected={group.id === area.id}
                                    onClick={() => setAreaId(group.id)}
                                >
                                    {group.name}
                                    <span className="font-sans tabular-nums opacity-80">{group.shops.length}</span>
                                </Chip>
                            ))}
                        </ScrollRow>

                        {(kujiCount > 0 || area.country === "jp") && (
                            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                                {kujiCount > 0 && (
                                    <Chip selected={kujiOnly} onClick={() => setKujiOnly((on) => !on)}>
                                        쿠지 파는 곳
                                        <span className="font-sans tabular-nums opacity-80">{kujiCount}</span>
                                    </Chip>
                                )}
                                {/* 2026-12-23 조사: 일본 가게는 지도 정보에 대부분 현금만 받는다고 나온다 */}
                                {area.country === "jp" && (
                                    <p className="text-[13px] text-ink-soft">일본 가챠샵은 대부분 현금만 받아요.</p>
                                )}
                            </div>
                        )}

                        <div className="mt-4">
                            <ShopMap shops={visible} onSelect={openShop} />
                        </div>

                        <section className="mt-8" aria-labelledby="shop-list-title">
                            {/* 손글씨는 글자가 좁아 "굿즈샵 6곳"이 붙어 보인다 — 글자 사이와 낱말 사이를 조금 벌린다(#401) */}
                            <h2
                                id="shop-list-title"
                                className="scribble font-display text-lg !tracking-wider [word-spacing:0.2em]"
                            >
                                {area.name} 굿즈샵 {visible.length}곳
                            </h2>
                            <ul className="mt-4 space-y-2">
                                {visible.map((shop) => (
                                    <li key={shop.id}>
                                        <ShopListItem shop={shop} viewHref={viewHref(shop.id)} />
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </>
                )}
            </div>
        </PageShell>
    );
}
