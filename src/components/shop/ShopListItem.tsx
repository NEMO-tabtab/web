import React from "react";

import { Badge, Chip } from "@/components/common";
import { formatCheckedOn, kindBadges, shopFacts } from "@/lib/shops/intro";
import type { Shop } from "@/lib/shops/schema";

export interface ShopListItemProps {
    shop: Shop;
    /** 내부 지도가 있는 가게에서 '내부 지도' 링크가 갈 곳 */
    viewHref: string;
}

/**
 * 지도 아래 목록의 가게 한 곳(#566) — 이름, 현지 이름, 주소, 자리·규모, 특징, 확인한 날과 출처.
 * 줄 전체를 링크로 만들지 않는다. 출처 링크와 '내부 지도' 링크가 그 안에 들어가기 때문이다(링크 안에 링크를 둘 수 없다).
 */
export function ShopListItem({ shop, viewHref }: ShopListItemProps) {
    const where = [shop.address, shop.floorNote].filter(Boolean).join(" · ");
    const facts = shopFacts(shop);
    const badges = kindBadges(shop);

    return (
        <article
            aria-labelledby={`shop-${shop.id}`}
            // 한글이 낱말 가운데에서 줄이 바뀌지 않게 한다. 앱 전체는 #546 에서 고친다
            className="break-keep rounded-nemo border border-line bg-cream px-4 py-3"
        >
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <h3 id={`shop-${shop.id}`} className="text-[15px] font-bold leading-snug">
                        {shop.name}
                    </h3>
                    {shop.localName && (
                        <p lang="ja" className="mt-0.5 text-[13px] text-ink-soft">
                            {shop.localName}
                        </p>
                    )}
                </div>
                {badges.length > 0 && (
                    <span className="flex shrink-0 gap-1 pt-0.5">
                        {badges.map((label) => (
                            <Badge key={label} variant="ink">
                                {label}
                            </Badge>
                        ))}
                    </span>
                )}
            </div>

            <p className="mt-1.5 text-[13px] text-ink-soft">{where}</p>
            {facts && <p className="mt-1 text-[13px] font-bold">{facts}</p>}
            {shop.note && <p className="mt-1 text-[13px]">{shop.note}</p>}

            <ShopSources shop={shop} />

            {shop.layoutVersion !== undefined && (
                <div className="mt-3">
                    <Chip href={viewHref}>내부 지도 보기</Chip>
                </div>
            )}
        </article>
    );
}

/** 확인한 날과 출처. 출처가 있으면 접어 두고 눌러서 펼친다 */
function ShopSources({ shop }: { shop: Shop }) {
    const checked = shop.checkedOn ? `${formatCheckedOn(shop.checkedOn)} 지도에서 영업 확인` : null;
    const sources = shop.sources ?? [];

    if (sources.length === 0) {
        return checked ? <p className="mt-2 text-xs text-ink-soft">{checked}</p> : null;
    }

    return (
        <details className="group mt-1 text-xs text-ink-soft">
            {/* 누르는 곳이 작은 글자 한 줄에 그치지 않게 위아래를 넓힌다 */}
            <summary className="-mx-1 cursor-pointer rounded px-1 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
                {[checked, `출처 ${sources.length}곳`].filter(Boolean).join(" · ")}
            </summary>
            <ul className="mb-1 space-y-0.5">
                {sources.map((source) => (
                    <li key={source.url}>
                        <a
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block py-1.5 font-bold text-ink underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                            {source.label}
                            <span className="sr-only"> (새 창에서 열림)</span>
                        </a>
                    </li>
                ))}
            </ul>
        </details>
    );
}
