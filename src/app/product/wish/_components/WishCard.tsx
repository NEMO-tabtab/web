"use client";

import Link from "next/link";

import { Badge, Button, Icon } from "@/components/common";
import { buttonSizes, buttonVariants } from "@/components/common/Button";
import { cn } from "@/lib/cn";
import type { Wish } from "@/lib/db";
import { unmarkWishGot } from "@/lib/db/wishes";
import { isGot, wishBuyLine, wishTitleLine } from "@/lib/wish/view";

import { WishArt } from "./WishArt";
import { WishMemo } from "./WishMemo";

/** 단추 모양의 링크 — 누르면 화면이 바뀌는 것은 button 이 아니라 a 다 */
const linkButton = "sticker-press inline-flex items-center justify-center gap-1.5 rounded-full font-bold";

export interface WishCardProps {
    wish: Wish;
    /** 이어 둔 물건 기록이 아직 있는가(지웠으면 false) */
    productAlive: boolean;
    showLinkImage: boolean;
}

/** 찜 하나. 내 사진이 없는 것이 보통이라 그림은 작게, 글을 크게 보여 준다(#218) */
export function WishCard({ wish, productAlive, showLinkImage }: WishCardProps) {
    const editHref = `/product/wish/edit?id=${wish.id}`;
    const title = wishTitleLine(wish);
    const buy = wishBuyLine(wish);

    return (
        <li className="sticker flex items-start gap-3 rounded-nemo bg-paper p-3">
            {/* 이름과 같은 곳으로 가는 링크라 키보드와 화면 읽기에서는 이름 하나만 남긴다 */}
            <Link href={editHref} tabIndex={-1} aria-hidden="true">
                <WishArt
                    seed={wish.id}
                    image={wish.image}
                    link={wish.link}
                    showLinkImage={showLinkImage}
                    alt=""
                    className="size-20"
                />
            </Link>

            <div className="min-w-0 flex-1 space-y-1">
                <Link href={editHref} className="block break-words font-bold">
                    {wish.name}
                </Link>
                {title && <p className="break-words text-[13px] text-ink-soft">{title}</p>}
                {buy && <p className="break-words text-[13px] tabular-nums">{buy}</p>}
                <WishMemo wish={wish} />

                <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isGot(wish) ? (
                        <>
                            <Badge variant="success" size="sm">
                                손에 넣음
                            </Badge>
                            {productAlive && (
                                <Link
                                    href={`/product/edit?id=${wish.gotProductId}`}
                                    className={cn(linkButton, buttonVariants.secondary, buttonSizes.sm)}
                                >
                                    굿즈 보기
                                </Link>
                            )}
                            <Button variant="ghost" size="sm" onClick={() => void unmarkWishGot(wish.id)}>
                                되돌리기
                            </Button>
                        </>
                    ) : (
                        <Link
                            href={`/product/add?wish=${wish.id}`}
                            className={cn(linkButton, buttonVariants.primary, buttonSizes.sm)}
                        >
                            손에 넣었어요
                        </Link>
                    )}
                    {wish.link && (
                        <a
                            href={wish.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(linkButton, buttonVariants.ghost, buttonSizes.sm)}
                        >
                            <Icon name="external-link" />
                            링크 열기
                        </a>
                    )}
                </div>
            </div>
        </li>
    );
}
