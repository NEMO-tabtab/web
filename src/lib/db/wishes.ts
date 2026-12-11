import { normalizeLink } from "@/lib/wish/link";

import { db, type ProductCatalog, type Wish } from "./index";
import { newId, normalizeCatalog } from "./products";

/*
 * 찜 — 갖고 싶은 것(#216). 물건 기록과 따로 둔다. 자산 합계·분석·계정 올리기는 products 만 읽으므로 찜이 섞이지 않는다.
 * 지울 때는 물건처럼 표시만 한다(R2). 넣어 둔 그림은 용량 때문에 바로 지운다.
 */

/** 예상 가격의 위 한계 — 가격 입력 칸(PriceInput)과 같은 9자리 */
export const WISH_PRICE_MAX = 999_999_999;

/** 화면이 넘겨주는 값 — id·시각·"손에 넣음"은 저장소가 채운다. 이름 말고는 모두 비워 둘 수 있다 */
export interface WishInput {
    name: string;
    work: string;
    catalog: ProductCatalog | null;
    expectedPrice: number | null;
    link: string;
    place: string;
    memo: string;
}

export const EMPTY_WISH: WishInput = {
    name: "",
    work: "",
    catalog: null,
    expectedPrice: null,
    link: "",
    place: "",
    memo: "",
};

/** 저장 직전에 값을 정리한다. 이름이 비면 저장하지 않는다 */
function normalize(input: WishInput): WishInput {
    const name = input.name.trim();
    if (!name) throw new Error("이름이 비어 있습니다");
    const price = input.expectedPrice;
    return {
        name,
        work: input.work.trim(),
        catalog: normalizeCatalog(input.catalog),
        expectedPrice:
            typeof price === "number" && Number.isFinite(price) && price >= 1
                ? Math.min(Math.round(price), WISH_PRICE_MAX)
                : null,
        link: normalizeLink(input.link),
        place: input.place.trim(),
        memo: input.memo.trim(),
    };
}

const isAlive = (wish: Wish) => wish.deletedAt === null;

/** 최근에 담은 것부터. 지운 찜은 빠진다 */
export async function listWishes(): Promise<Wish[]> {
    const wishes = await db.wishes.orderBy("createdAt").reverse().toArray();
    return wishes.filter(isAlive);
}

/** 없거나 지웠으면 undefined */
export async function getWish(id: string): Promise<Wish | undefined> {
    const wish = await db.wishes.get(id);
    return wish && isAlive(wish) ? wish : undefined;
}

/** 그림은 미리 줄여서 넘길 것(src/lib/image.ts) */
export async function createWish(input: WishInput, image: Blob | null = null): Promise<string> {
    const now = Date.now();
    const id = newId();
    await db.wishes.add({
        ...normalize(input),
        id,
        image,
        gotProductId: null,
        gotAt: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
    });
    return id;
}

/** 살아 있는 찜 하나를 고친다. 없으면 던진다 */
async function change(id: string, patch: (current: Wish) => Partial<Wish>): Promise<void> {
    await db.transaction("rw", db.wishes, async () => {
        const current = await db.wishes.get(id);
        if (!current || !isAlive(current)) throw new Error(`찜을 찾을 수 없습니다: ${id}`);
        await db.wishes.put({ ...current, ...patch(current), updatedAt: Date.now() });
    });
}

/** `image` 를 넘기지 않으면 그림은 그대로 두고, null 을 넘기면 뺀다 */
export async function updateWish(id: string, input: WishInput, image?: Blob | null): Promise<void> {
    const values = normalize(input);
    await change(id, () => (image === undefined ? values : { ...values, image }));
}

export async function deleteWish(id: string): Promise<void> {
    await change(id, () => ({ deletedAt: Date.now(), image: null }));
}

/** 손에 넣었다 — 새로 만든 물건 기록과 잇는다. 찜은 지우지 않고 남긴다 */
export async function markWishGot(id: string, productId: string): Promise<void> {
    await change(id, () => ({ gotProductId: productId, gotAt: Date.now() }));
}

/** 잘못 눌렀을 때 "아직"으로 되돌린다. 이었던 물건 기록은 그대로 둔다 */
export async function unmarkWishGot(id: string): Promise<void> {
    await change(id, () => ({ gotProductId: null, gotAt: null }));
}
