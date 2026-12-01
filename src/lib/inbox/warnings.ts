/*
 * 대기 항목이 이미 있는 것 같은지(#292). 알려 주기만 하고 막지 않는다 —
 * 블라인드 상품은 바코드가 같고, 같은 것을 두 개 뽑았을 수도 있다.
 */

import { findSeen, type InboxItem } from "@/lib/db/inbox";
import { findProductByBarcode, getProduct } from "@/lib/db/products";

type Checked = Pick<InboxItem, "id" | "hash" | "barcode">;

/** 항목 id → 알릴 말. 알릴 것이 없는 항목은 넣지 않는다 */
export async function findWarnings(items: readonly Checked[]): Promise<Record<string, string[]>> {
    const warnings: Record<string, string[]> = {};
    const earlier = new Set<string>();

    for (const item of items) {
        const found: string[] = [];

        if (item.hash) {
            if (earlier.has(item.hash)) {
                found.push("같은 사진이 대기함에 또 있어요.");
            } else {
                const seen = await findSeen(item.hash);
                // 지운 기록이면 알리지 않는다
                if (seen && seen.productId !== item.id && (await getProduct(seen.productId))) {
                    found.push("전에 기록한 사진이에요.");
                }
            }
            earlier.add(item.hash);
        }

        if (item.barcode) {
            const owned = await findProductByBarcode(item.barcode);
            if (owned) found.push(`같은 바코드의 물건이 있어요: ${owned.name}`);
        }

        if (found.length > 0) warnings[item.id] = found;
    }

    return warnings;
}
