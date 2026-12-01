/*
 * 대기 항목 → 저장할 기록(#292). 화면과 떼어 둔 순수 함수라 테스트로 확인한다.
 */

import { fillRegistration } from "@/lib/ai/photoFill";
import type { InboxItem } from "@/lib/db/inbox";
import type { ProductInput } from "@/lib/db/products";
import { quickInputs, type QuickCommon } from "@/lib/quickAdd";

export interface InboxRecord {
    /** 대기 항목의 id = 저장할 물건의 id */
    id: string;
    input: ProductInput;
    photos: Blob[];
}

/** 사진을 남기지 않는데 이름도 없으면 무엇인지 알 수 없는 기록이 된다 */
export function needsName(item: InboxItem, seriesName: string): boolean {
    return item.keepPhoto === false && !item.name.trim() && !seriesName.trim();
}

const toPrice = (text: string) => {
    const price = Number(text);
    return Number.isFinite(price) && price > 0 ? Math.round(price) : 0;
};

export function inboxRecords(items: readonly InboxItem[], common: QuickCommon): InboxRecord[] {
    const hasSeries = Boolean(common.seriesName?.trim());
    // 시리즈를 골랐으면 사진마다의 이름은 그 시리즈의 종류다 — AI·바코드가 채운 이름은 종류가 아니라서 넘기지 않는다
    const names = items.map((item) => (hasSeries && item.autoName && item.name === item.autoName ? "" : item.name));

    // 구매일은 항목마다 정하므로 여기서는 비워 둔다
    return quickInputs(names, common, "").map((base, index) => {
        const item = items[index];
        const input: ProductInput = {
            ...base,
            price: item.price?.trim() ? toPrice(item.price) : base.price,
            purchaseDate: item.purchaseDate || item.addedDay,
            barcode: item.barcode ?? "",
            brandName: item.brandName ?? "",
        };
        return {
            id: item.id,
            input: item.fill ? fillRegistration(input, item.fill).next : input,
            photos: item.keepPhoto === false ? [] : [item.photo],
        };
    });
}
