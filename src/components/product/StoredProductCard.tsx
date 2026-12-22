"use client";

import { Badge, Icon, ProductCard, type ProductCardProps } from "@/components/common";
import type { Product } from "@/lib/db";
import { useCoverPicture } from "@/lib/cutout/useCoverPicture";
import { productValue } from "@/lib/db/products";
import { GACHA_LABEL, isGacha } from "@/lib/gacha";
import { productEditHref } from "@/lib/productHref";
import { isUnnamed, UNNAMED } from "@/lib/quickAdd";
import { originShort } from "@/lib/shops/origin";

// 주소 만드는 함수는 테스트할 수 있게 lib 로 옮겼다 — 예전 import 자리를 위해 여기서도 내보낸다
export { productEditHref };

export interface StoredProductCardProps extends Pick<ProductCardProps, "badge" | "meta" | "layout" | "className"> {
    product: Product;
    /** 메모를 설명 줄로 보여줄지 */
    showMemo?: boolean;
    /** 수정 화면에서 이름 칸을 먼저 눌러 둘지 — '이름을 안 적은 물건'만 골라 둔 목록에서만 켠다(#555) */
    fillName?: boolean;
}

/**
 * 기기에 저장된 제품 한 건을 ProductCard 로 그린다.
 * 대표 사진은 IndexedDB 의 Blob 이라 카드마다 직접 읽어 URL 로 바꾼다. 누끼가 있으면 스티커로 보여 준다(#269).
 */
export function StoredProductCard({
    product,
    showMemo = false,
    fillName = false,
    meta,
    ...props
}: StoredProductCardProps) {
    const picture = useCoverPicture(product.id);
    // 뽑은 곳은 카드 안의 글로만 보여 준다. 카드 전체가 링크라 지도로 가는 링크를 겹쳐 넣지 않는다
    const origin = product.origin ? (
        // 두 칸 그리드에서는 한 줄이면 기기 번호가 잘린다 — 두 줄까지 보여 준다
        <span className="flex min-w-0 items-start gap-1 text-[11px] text-ink-mid">
            <Icon name="map-pin" className="mt-0.5 shrink-0" />
            <span className="line-clamp-2 break-keep">{originShort(product.origin)}</span>
        </span>
    ) : null;

    // 가챠로 뽑았다고 기록된 물건에만 작은 딱지를 붙인다(#400)
    const gacha = isGacha(product) ? <Badge size="sm">{GACHA_LABEL}</Badge> : null;

    return (
        <ProductCard
            // 이름 없이 담은 물건은 '이름 없는 물건'으로 저장된다 — 빈 글자만 보면 안 된다
            href={productEditHref(product.id, { fillName: fillName && isUnnamed(product) })}
            name={product.name || UNNAMED}
            price={productValue(product)}
            description={showMemo ? product.memo || undefined : undefined}
            // 사진이 없으면 넘기지 않는다 — ProductCard 가 손그림 상자 아이콘(fallbackIcon)을 세운다.
            // 여러 장이 한꺼번에 나오는 자리라 캐릭터를 세우지 않는다(docs/design-system.md U8)
            imageSrc={picture?.url}
            imageFit={picture?.sticker ? "contain" : "cover"}
            meta={
                meta || gacha || origin ? (
                    <>
                        {meta}
                        {gacha}
                        {origin}
                    </>
                ) : undefined
            }
            {...props}
        />
    );
}
