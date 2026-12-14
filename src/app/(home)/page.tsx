"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge, Chip, EmptyState, Icon, PageShell, Section } from "@/components/common";
import { ScrollRow } from "@/components/common/ScrollRow";
import { Tabs } from "@/components/common/Tabs";
import { NemoFace } from "@/components/NemoFace";
import { NemoLogo } from "@/components/NemoLogo";
import { StoredProductCard } from "@/components/product/StoredProductCard";
import { useInboxCount, useProducts, useWishes } from "@/lib/db/hooks";
import { EMPTY_QUERY, facetOptions, productQueryHref, type FacetField } from "@/lib/productSearch";

/** 분포 칩의 기준 축 — 예전 "카테고리별 / 공간별" 탭을 그대로 이어받는다 */
const TABS = [
    { value: "category", label: "카테고리별" },
    { value: "space", label: "공간별" },
] as const;

type TabValue = (typeof TABS)[number]["value"];

/** 탭마다 묶는 칸 — 제품 화면의 필터와 같은 칸이라 칩을 누르면 그 필터가 걸린 목록으로 간다 */
const TAB_FIELD: Record<TabValue, FacetField> = { category: "category", space: "place" };

/** 홈의 최근 등록 줄에 세워둘 카드 수 — 넘으면 끝의 "더 보기"가 제품 탭으로 보낸다(#395) */
const RECENT_LIMIT = 5;
/** 한 줄에 늘어놓을 분포 칩 수 — 넘치면 "그 외 n" 으로 접는다 */
const CHIP_LIMIT = 6;

export default function Home() {
    const [selectedTab, setSelectedTab] = useState<TabValue>("category");
    // 기기 저장소를 읽는다 — 다른 화면에서 등록·삭제하면 저절로 다시 그려진다
    const stored = useProducts();
    /** 넣어 두고 아직 기록하지 않은 사진(#294) */
    const waiting = useInboxCount() ?? 0;
    /** 갖고 싶어서 담아 둔 것(#216). 홈에서는 개수만 알리고 목록은 굿즈 탭의 '찜'이 보여 준다 */
    const wished = useWishes()?.length ?? 0;
    const loading = stored === undefined;
    const products = useMemo(() => stored ?? [], [stored]);
    const totalCount = products.length;

    /**
     * 선택한 축으로 묶는다. 비어 있는 값은 "미지정" 으로 모은다(맨 뒤).
     * 제품 화면의 필터 칩과 같은 함수라, 많이 모인 갈래부터 놓이고 누르면 같은 조건의 목록이 열린다.
     * 숫자는 보이지 않는다 — 홈은 수치가 아니라 할 일을 먼저 보이고, 개수와 금액은 분석 화면이 보인다(#479).
     */
    const distribution = useMemo(
        () => facetOptions(products, EMPTY_QUERY, TAB_FIELD[selectedTab]),
        [products, selectedTab],
    );

    const recent = products.slice(0, RECENT_LIMIT);
    const restProducts = products.length - recent.length;
    const shownChips = distribution.slice(0, CHIP_LIMIT);
    const restCount = distribution.length - shownChips.length;

    return (
        <PageShell width="wide" className="space-y-4">
            {/* 브랜드 머리 — 심볼 + 이름, 그 오른쪽에 작은 알약 한 줄(#394) */}
            <header className="flex items-center gap-2.5">
                <NemoLogo size={42} />
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <h1 className="font-display text-2xl leading-none">NEMO</h1>
                    <Badge className="bg-paper">오늘도 차곡차곡!</Badge>
                </div>
            </header>

            {loading ? (
                <p className="py-16 text-center text-sm text-ink-soft">여는 중…</p>
            ) : (
                <div className="flex flex-col gap-4">
                    {/* 할 일 — 앱을 여는 순간 이어서 할 것. 해당하는 것이 없으면 줄 전체가 없고, 재촉하는 말도 하지 않는다(#479) */}
                    {(waiting > 0 || wished > 0) && (
                        <section aria-label="할 일" className="flex flex-col gap-2.5">
                            {waiting > 0 && (
                                <TodoRow
                                    href="/product/quick"
                                    title={`등록 대기 ${waiting}개`}
                                    hint="넣어 둔 사진을 이어서 기록해 주세요."
                                />
                            )}
                            {wished > 0 && (
                                <TodoRow
                                    href="/product/wish"
                                    title={`찜한 것 ${wished}개`}
                                    hint="손에 넣었다면 '손에 넣었어요'로 기록해요."
                                />
                            )}
                        </section>
                    )}

                    {/* 인사 카드 — 캐릭터와 한 마디, 그리고 유일한 먹 채움 버튼. 금액·개수는 분석 화면에 있다 */}
                    <section className="sticker relative flex items-center gap-3 rounded-nemo bg-paper px-4 py-4">
                        {/* 분석은 하단 메뉴의 칸이 아니라 여기서 들어간다(#393). 물건이 없으면 볼 것이 없어 두지 않는다 */}
                        {totalCount > 0 && (
                            <Link
                                href="/analysis"
                                className="absolute right-2 top-1.5 inline-flex h-8 items-center gap-0.5 rounded-full px-2 text-xs font-bold text-ink-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                            >
                                분석
                                <Icon name="chevron-right" className="text-base" />
                            </Link>
                        )}
                        <span className="shrink-0 leading-none">
                            <NemoFace size={76} />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="pr-12 font-display text-[17px] leading-snug">
                                {totalCount === 0 ? "아직 기록한 물건이 없어요" : "오늘은 뭘 기록할까요?"}
                            </p>
                            {totalCount === 0 && (
                                <p className="mt-0.5 text-[12px] text-ink-soft">첫 물건을 기록하면 여기에 쌓여요.</p>
                            )}
                            <Link
                                href="/product/quick"
                                className="sticker sticker-press mt-2 block w-fit rounded-full bg-ink px-4 py-1.5 text-[13px] font-bold text-paper"
                            >
                                + 물건 등록
                            </Link>
                        </div>
                    </section>

                    {products.length > 0 ? (
                        <>
                            {/* 분포 — 기준 축을 바꿔가며 어디에 무엇이 모여 있는지 본다 */}
                            <section className="space-y-3">
                                <Tabs
                                    items={TABS}
                                    value={selectedTab}
                                    onChange={setSelectedTab}
                                    aria-label="분포 기준"
                                />
                                <div className="flex flex-wrap gap-2">
                                    {/* 누르면 그 조건이 걸린 제품 목록으로 간다 — "미지정"은 값을 적지 않은 물건만 */}
                                    {shownChips.map((option) => (
                                        <Chip
                                            key={option.value}
                                            href={productQueryHref({ [TAB_FIELD[selectedTab]]: option.value })}
                                        >
                                            {option.label}
                                        </Chip>
                                    ))}
                                    {restCount > 0 && (
                                        <Chip as="span" className="text-ink-soft">
                                            그 외 더 있어요
                                        </Chip>
                                    )}
                                </div>
                            </section>

                            {/* 최근 등록 — 스크랩북처럼 살짝 기운 카드를 한 줄로 늘어놓고 옆으로 넘긴다 */}
                            <Section
                                title="최근 등록"
                                action={
                                    <Link href="/product" className="text-[12px] font-bold text-ink-soft">
                                        전체 보기 →
                                    </Link>
                                }
                            >
                                <ScrollRow
                                    label="최근 등록한 물건"
                                    list
                                    trackClassName="paste-grid items-stretch gap-3 py-2"
                                >
                                    {recent.map((item) => (
                                        <li key={item.id} className="flex w-40 shrink-0 sm:w-44">
                                            <StoredProductCard
                                                product={item}
                                                className="w-full"
                                                meta={
                                                    (item.place || item.category) && (
                                                        <Badge size="sm">{item.place || item.category}</Badge>
                                                    )
                                                }
                                            />
                                        </li>
                                    ))}
                                    {/* 다 보여 주지 못할 때만 — 제품 탭은 최근 등록순으로 열린다 */}
                                    {restProducts > 0 && (
                                        <li className="flex w-40 shrink-0 sm:w-44">
                                            <MoreCard rest={restProducts} />
                                        </li>
                                    )}
                                </ScrollRow>
                            </Section>
                        </>
                    ) : (
                        // 등록 버튼은 위 인사 카드와 하단 메뉴의 '등록' 칸에 있다 — 여기서는 문장으로만 안내한다
                        <EmptyState
                            title="아직 등록한 물건이 없어요"
                            description="위의 '+ 물건 등록' 을 눌러 첫 물건을 기록해 보세요."
                        />
                    )}
                </div>
            )}
        </PageShell>
    );
}

/** 할 일 줄의 한 칸 — 누르면 이어서 할 화면으로 간다. 먹을 채우지 않아 아래 '+ 물건 등록'이 가장 센 면으로 남는다 */
function TodoRow({ href, title, hint }: { href: string; title: string; hint: string }) {
    return (
        <Link
            href={href}
            className="sticker sticker-press flex items-center justify-between gap-3 rounded-nemo bg-cream px-4 py-3"
        >
            <span className="min-w-0">
                <span className="block text-sm font-bold">{title}</span>
                <span className="block text-xs text-ink-soft">{hint}</span>
            </span>
            <Icon name="chevron-right" className="text-lg text-ink-soft" />
        </Link>
    );
}

/** 최근 등록 줄의 끝 카드 — 제품 탭(최근 등록순)으로 간다 */
function MoreCard({ rest }: { rest: number }) {
    return (
        <Link
            href={productQueryHref({})}
            className="sticker sticker-press flex w-full flex-col items-center justify-center gap-2 rounded-nemo bg-paper px-3 py-6 text-center"
        >
            <span className="sticker flex h-11 w-11 items-center justify-center rounded-full bg-ink text-paper">
                <Icon name="chevron-right" className="text-2xl" />
            </span>
            <span className="text-sm font-bold">더 보기</span>
            <span className="text-[11px] text-ink-soft">
                <span className="font-sans tabular-nums">{rest}</span>개 더 있어요
            </span>
        </Link>
    );
}
