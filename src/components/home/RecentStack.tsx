"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button, Icon } from "@/components/common";
import { productEditHref } from "@/components/product/StoredProductCard";
import { cn } from "@/lib/cn";
import { useCoverPicture } from "@/lib/cutout/useCoverPicture";
import type { Product } from "@/lib/db";
import { CARD_MAX_WIDTH, STAGE_HEIGHT, cardSize } from "@/lib/pager/stack";
import { useStackPager } from "@/lib/pager/useStackPager";
import { productQueryHref } from "@/lib/productSearch";
import { UNNAMED } from "@/lib/quickAdd";
import { useReducedMotion } from "@/lib/useReducedMotion";

export interface RecentStackProps {
    /** 최근에 기록한 물건. 맨 앞이 가장 최근이고 맨 위에 놓인다 */
    products: readonly Product[];
    /** 여기에 다 놓지 못한 나머지 수. 0보다 크면 끝에 '더 보기' 카드가 한 장 더 쌓인다 */
    rest: number;
}

/**
 * 홈의 '최근 등록' — 카드가 쌓여 있고 맨 위 카드를 옆으로 밀면 넘어가며 뒤 카드가 올라온다(#484 시험 화면에서 고른 안, #526).
 * 끌면 따라오고, 놓으면 목표를 지나쳤다가 돌아와 붙는다(튕김 23%·늘어남 5%). 움직임을 줄이도록 설정한 기기에서는 바로 붙는다.
 * 카드에는 사진(오렸으면 스티커)·이름·시리즈를 보이고 가격은 보이지 않는다(홈은 수치를 뺀 방향, #479).
 */
export function RecentStack({ products, rest }: RecentStackProps) {
    const count = products.length + (rest > 0 ? 1 : 0);
    const reduced = useReducedMotion();
    const { stageRef, cardRefs, handlers, index, goTo, box } = useStackPager({ count, reduced });
    const size = cardSize(box);
    const keys = [...products.map((product) => product.id), ...(rest > 0 ? ["more"] : [])];

    return (
        <div className="space-y-2">
            <div
                ref={stageRef}
                role="group"
                aria-roledescription="carousel"
                aria-label="최근 등록한 물건"
                tabIndex={0}
                // 손가락이 가로로 움직이면 우리가 받고, 세로는 화면 스크롤에 맡긴다.
                // isolate — 카드의 쌓임 순서(z-index 최대 300)를 이 상자 안에 가둔다. 빼면 카드가 하단 메뉴(z-40) 위에 그려져 메뉴가 눌리지 않는다(#528)
                className="relative isolate touch-pan-y overflow-hidden rounded-nemo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                style={{ height: STAGE_HEIGHT }}
                {...handlers}
            >
                {box.width > 0 &&
                    keys.map((key, i) => (
                        <Slide
                            key={key}
                            label={`${i + 1} / ${count}`}
                            inactive={i !== index}
                            size={size}
                            refCallback={(el) => {
                                cardRefs.current[i] = el;
                            }}
                        >
                            {i < products.length ? (
                                <RecentCard product={products[i]} position={i + 1} total={products.length} />
                            ) : (
                                <MoreCard rest={rest} />
                            )}
                        </Slide>
                    ))}
            </div>

            {count > 1 && (
                // 넓은 화면에서는 카드 너비에 맞춰 모은다(휴대폰에서는 화면 너비 그대로)
                <div className="mx-auto flex w-full items-center justify-between gap-3" style={{ maxWidth: CARD_MAX_WIDTH }}>
                    <Button variant="secondary" size="sm" disabled={index === 0} onClick={() => goTo(index - 1)}>
                        이전
                    </Button>
                    <div className="flex min-w-0 flex-wrap items-center justify-center gap-1.5" aria-hidden>
                        {keys.map((key, i) => (
                            <span
                                key={key}
                                className={cn("h-2 w-2 rounded-full border border-ink", i === index ? "bg-ink" : "bg-paper")}
                            />
                        ))}
                    </div>
                    <Button variant="secondary" size="sm" disabled={index === count - 1} onClick={() => goTo(index + 1)}>
                        다음
                    </Button>
                </div>
            )}
            <p role="status" className="sr-only">
                {index + 1} / {count}번째
            </p>
        </div>
    );
}

/** 쌓인 카드 한 장의 자리. 위치와 모양은 `useStackPager` 가 style 에 직접 쓴다. 맨 위가 아닌 카드는 누를 수 없다 */
function Slide({
    label,
    inactive,
    size,
    refCallback,
    children,
}: {
    label: string;
    inactive: boolean;
    size: { width: number; height: number };
    refCallback: (el: HTMLDivElement | null) => void;
    children: ReactNode;
}) {
    return (
        <div
            ref={refCallback}
            role="group"
            aria-roledescription="slide"
            aria-label={label}
            // 뒤에 쌓인 카드는 화면 읽기와 키보드·눌림에서 빠진다(링크가 들어 있어서 aria-hidden 으로는 부족하다)
            inert={inactive}
            className="absolute inset-0 m-auto will-change-transform"
            style={{ width: size.width, height: size.height }}
        >
            {children}
        </div>
    );
}

/** 큰 카드 한 장 — 위는 사진(오렸으면 스티커), 아래는 시리즈와 이름. 누르면 그 물건으로 간다 */
function RecentCard({ product, position, total }: { product: Product; position: number; total: number }) {
    const picture = useCoverPicture(product.id);
    // 시리즈는 고르거나 적었을 때만 있다(예전 기록에는 필드가 아예 없다)
    const series = product.catalog?.seriesName;
    return (
        <Link
            href={productEditHref(product.id)}
            draggable={false}
            className="sticker sticker-press flex h-full w-full select-none flex-col overflow-hidden rounded-nemo bg-paper"
        >
            <div className={cn("obj-stage relative min-h-0 flex-1", picture ? "bg-cream" : "bg-sand text-stone")}>
                {picture ? (
                    <>
                        <Image
                            src={picture.url}
                            alt=""
                            fill
                            sizes="(min-width: 640px) 440px, 80vw"
                            draggable={false}
                            className={picture.sticker ? "object-contain p-4" : "object-cover"}
                        />
                        <span aria-hidden="true" className="print-grain" />
                    </>
                ) : (
                    // 사진이 없으면 목록과 같은 손그림 상자를 세운다(캐릭터는 여러 장이 나오는 자리에 세우지 않는다, U8)
                    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-6xl">
                        <Icon name="box" />
                    </span>
                )}
                <span className="sticker absolute left-3 top-3 rounded-full bg-paper px-2.5 py-0.5 text-[11px] font-bold">
                    <span className="font-sans tabular-nums">
                        {position} / {total}
                    </span>
                </span>
            </div>
            <div className="space-y-1 border-t-2 border-ink px-4 py-3">
                {series && <p className="truncate text-[12px] font-bold text-ink-soft">{series}</p>}
                <p className="line-clamp-2 break-keep font-display text-xl leading-snug">{product.name || UNNAMED}</p>
            </div>
        </Link>
    );
}

/** 쌓인 카드의 끝 — 다 보여 주지 못한 물건이 있을 때만. 제품 탭은 최근 등록순으로 열린다 */
function MoreCard({ rest }: { rest: number }) {
    return (
        <Link
            href={productQueryHref({})}
            draggable={false}
            className="sticker sticker-press flex h-full w-full select-none flex-col items-center justify-center gap-2 rounded-nemo bg-paper px-3 text-center"
        >
            <span className="sticker flex h-14 w-14 items-center justify-center rounded-full bg-ink text-paper">
                <Icon name="chevron-right" className="text-3xl" />
            </span>
            <span className="font-display text-xl">더 보기</span>
            <span className="text-[12px] text-ink-soft">
                <span className="font-sans tabular-nums">{rest}</span>개 더 있어요
            </span>
        </Link>
    );
}
