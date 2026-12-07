import type { ProductCatalog, ProductListing } from "@/lib/db";
import { formatWon } from "@/lib/format";
import { UNNAMED } from "@/lib/quickAdd";

/*
 * 판매 카드(#363, 결정 기록 0015) — 내놓은 물건을 다른 앱에 올릴 그림으로 만든다.
 * 이 파일은 카드에 적을 글을 정하는 계산만 맡는다(브라우저 없이 시험할 수 있다). 그리는 것은 listingCardRender.ts.
 * 카드에는 사용자가 적은 것만 들어간다 — 위치와 연락처는 넣지 않는다.
 */

export interface ListingCardInput {
    name: string;
    catalog: Pick<ProductCatalog, "seriesName" | "variantName"> | null;
    count: number;
    listing: ProductListing;
}

export interface ListingCardText {
    /** "팔아요" 또는 "바꿔요" */
    badge: string;
    title: string;
    /** "시리즈 · 종류". 시리즈를 적지 않았으면 null */
    series: string | null;
    /** 수량이 2개 이상일 때만 "3개" */
    quantity: string | null;
    /** 팔아요일 때만. 가격을 적지 않았으면 "가격은 대화로" */
    price: string | null;
    note: string | null;
}

export const BADGE: Record<ProductListing["kind"], string> = { sell: "팔아요", swap: "바꿔요" };

export const PRICE_UNSET = "가격은 대화로";

/** 카드에 적을 글. 이름이 비면 "이름 없는 물건" */
export function listingCardText({ name, catalog, count, listing }: ListingCardInput): ListingCardText {
    const seriesName = catalog?.seriesName.trim();
    const variantName = catalog?.variantName?.trim();
    return {
        badge: BADGE[listing.kind],
        title: name.trim() || UNNAMED,
        series: seriesName ? (variantName ? `${seriesName} · ${variantName}` : seriesName) : null,
        quantity: count >= 2 ? `${count}개` : null,
        price:
            listing.kind === "sell"
                ? listing.askingPrice
                    ? `${formatWon(listing.askingPrice)}원`
                    : PRICE_UNSET
                : null,
        note: listing.note.trim() || null,
    };
}

/**
 * 글을 `maxWidth` 안에 들어가게 줄로 나눈다. 한글은 어디서든 끊고, 줄이 `maxLines` 를 넘으면 마지막 줄 끝을 …로 줄인다.
 * `measure` 는 글자 폭을 재는 함수(캔버스의 measureText).
 */
export function wrapLines(
    measure: (text: string) => number,
    text: string,
    maxWidth: number,
    maxLines: number,
): string[] {
    const lines: string[] = [];
    let line = "";
    const chars = Array.from(text.replace(/\s+/g, " ").trim());

    for (let i = 0; i < chars.length; i++) {
        const next = line + chars[i];
        if (measure(next) <= maxWidth || line === "") {
            line = next;
            continue;
        }
        lines.push(line.trimEnd());
        line = chars[i] === " " ? "" : chars[i];
        if (lines.length === maxLines) break;
    }
    if (lines.length < maxLines && line) lines.push(line.trimEnd());

    // 남은 글이 있는데 줄이 다 찼다 — 마지막 줄을 …로 닫는다
    const used = lines.join("").replace(/\s+/g, "").length;
    const total = chars.join("").replace(/\s+/g, "").length;
    if (lines.length > 0 && used < total) {
        let last = lines[lines.length - 1];
        while (last.length > 0 && measure(`${last}…`) > maxWidth) last = last.slice(0, -1);
        lines[lines.length - 1] = `${last.trimEnd()}…`;
    }
    return lines.slice(0, maxLines);
}
