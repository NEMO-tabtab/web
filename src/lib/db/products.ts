import Dexie from "dexie";

import { currentAnonymousPhotoCap, currentProductLimit } from "@/lib/quota/currentLimit";
import { PhotoLimitError } from "@/lib/quota/photoLimit";
import { ProductLimitError } from "@/lib/quota/productLimit";

import {
    db,
    type ImageCutout,
    type Product,
    type ProductCatalog,
    type ProductImage,
    type ProductListing,
} from "./index";

/** 제품 한 건에 붙일 수 있는 사진 수 */
export const MAX_IMAGES = 3;

/** 내놓기 메모의 길이(#361). 판매 카드 그림에 들어가므로 짧게 둔다 */
export const LISTING_NOTE_MAX = 100;

/** 화면이 넘겨주는 값 — id·시각·동기화 필드는 저장소가 채운다 */
export type ProductInput = Omit<Product, "id" | "createdAt" | "updatedAt" | "deletedAt" | "serverId" | "ownerId">;

export interface ImageChanges {
    /** 지울 기존 사진 id */
    removeIds?: string[];
    /** 뒤에 덧붙일 새 사진 */
    add?: Blob[];
}

/**
 * crypto.randomUUID 는 보안 컨텍스트(HTTPS·localhost)에서만 있다.
 * 휴대폰으로 개발 서버(http://192.168.x.x)에 붙어 테스트할 때도 깨지지 않게 대체 경로를 둔다.
 */
export function newId(): string {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const isAlive = (product: Product) => product.deletedAt === null;

/**
 * 저장 직전에 값을 정리한다 — 선물이면 가격 0, 수량은 1 이상 정수. 이름이 비면 저장하지 않는다.
 * 뽑은 곳(origin)은 넘겨준 때만 바꾼다. 빠져 있으면 수정할 때 기존 값을 그대로 둔다 — 뽑은 곳을 모르는
 * 호출이 기록을 지우지 않게 하기 위해서다. 지우려면 null 을 넘긴다. 시리즈·종류(catalog)와 내놓기(listing)도 같다.
 */
function normalize(input: ProductInput): ProductInput {
    if (!input.name.trim()) throw new Error("이름이 비어 있습니다");
    const price = Number.isFinite(input.price) && input.price > 0 ? Math.round(input.price) : 0;
    const count = Number.isFinite(input.count) && input.count >= 1 ? Math.floor(input.count) : 1;
    const { origin, catalog, listing, ...rest } = input;
    return {
        ...rest,
        name: input.name.trim(),
        price: input.isGift ? 0 : price,
        count,
        place: input.place.trim(),
        barcode: input.barcode.trim(),
        ...(origin === undefined ? {} : { origin }),
        ...(catalog === undefined ? {} : { catalog: normalizeCatalog(catalog) }),
        ...(listing === undefined ? {} : { listing: normalizeListing(listing) }),
    };
}

/**
 * 내놓기를 정리한다(#361). 모르는 종류면 내놓지 않은 것(null)으로 본다.
 * 가격은 팔아요일 때 0보다 큰 정수(원)만 남기고, 바꿔요이면 가격을 두지 않는다. 메모는 앞뒤 공백을 떼고 길이를 자른다.
 */
export function normalizeListing(listing: ProductListing | null): ProductListing | null {
    if (!listing || (listing.kind !== "sell" && listing.kind !== "swap")) return null;
    const price = listing.askingPrice;
    const askingPrice =
        listing.kind === "sell" && typeof price === "number" && Number.isFinite(price) && price >= 1
            ? Math.round(price)
            : null;
    return { kind: listing.kind, askingPrice, note: (listing.note ?? "").trim().slice(0, LISTING_NOTE_MAX) };
}

/** 이름의 앞뒤 공백을 떼고, 시리즈 이름이 비면 "고르지 않음"(null)으로, 종류 이름이 비면 "모름"(null)으로 */
export function normalizeCatalog(catalog: ProductCatalog | null): ProductCatalog | null {
    if (!catalog) return null;
    const seriesName = catalog.seriesName.trim();
    if (!seriesName) return null;
    const variantName = catalog.variantName?.trim() || null;
    return {
        seriesId: catalog.seriesId,
        seriesName,
        // 종류 이름이 없으면 종류 id 도 뜻이 없다
        variantId: variantName ? catalog.variantId : null,
        variantName,
    };
}

/** 최근 등록 순. 삭제한 물건은 빠진다 */
export async function listProducts(): Promise<Product[]> {
    const products = await db.products.orderBy("createdAt").reverse().toArray();
    return products.filter(isAlive);
}

/** 지금 담아 둔 물건 수. 삭제한 물건은 세지 않는다 */
export async function countProducts(): Promise<number> {
    return db.products.filter(isAlive).count();
}

/** 없거나 삭제됐으면 undefined */
export async function getProduct(id: string): Promise<Product | undefined> {
    const product = await db.products.get(id);
    return product && isAlive(product) ? product : undefined;
}

export async function findProductByBarcode(barcode: string): Promise<Product | undefined> {
    const code = barcode.trim();
    if (!code) return undefined;
    return db.products.where("barcode").equals(code).filter(isAlive).first();
}

export async function listImages(productId: string): Promise<ProductImage[]> {
    return db.images.where("[productId+order]").between([productId, Dexie.minKey], [productId, Dexie.maxKey]).toArray();
}

/** 대표 사진(가장 앞 순서) */
export async function getCoverImage(productId: string): Promise<ProductImage | undefined> {
    return db.images.where("[productId+order]").between([productId, Dexie.minKey], [productId, Dexie.maxKey]).first();
}

/**
 * 사진 Blob 은 미리 줄여서 넘길 것 — 트랜잭션 안에서 IndexedDB 가 아닌 비동기 작업을
 * 기다리면 트랜잭션이 저절로 닫힌다.
 *
 * `id` 를 넘기면 그 id 로 저장하고, 이미 있으면 아무것도 하지 않는다. 등록 대기함처럼 저장과 "대기에서 빼기"가
 * 다른 DB 라 한 번에 묶이지 않는 곳에서, 다시 눌러도 같은 물건이 두 번 생기지 않게 한다(#289).
 *
 * 로그인하지 않았으면 담아 둔 물건이 한도(10개)에 닿은 뒤로는 새로 담지 않고 `ProductLimitError` 를 던진다(#311).
 * 세는 것과 담는 것이 한 트랜잭션이라, 탭 두 개에서 동시에 눌러도 한도를 넘지 않는다.
 * 사진이 로그인하지 않았을 때의 한도(물건당 1장, #388)보다 많으면 아무것도 담지 않고 `PhotoLimitError` 를 던진다.
 * 사진을 말없이 버리지 않고, 화면이 알려서 사용자가 고르게 하려는 것이다.
 */
export async function createProduct(input: ProductInput, images: Blob[] = [], id: string = newId()): Promise<string> {
    const now = Date.now();
    const limit = currentProductLimit();
    const photoCap = currentAnonymousPhotoCap();
    if (photoCap !== undefined && images.length > photoCap) throw new PhotoLimitError(photoCap);

    await db.transaction("rw", db.products, db.images, async () => {
        // 지운 기록(삭제 표시)이어도 되살리지 않는다
        if (await db.products.get(id)) return;
        // 같은 id 로 다시 눌러도 이미 담은 것은 위에서 끝난다. 새로 담는 것만 센다
        if (limit !== Infinity && (await db.products.filter(isAlive).count()) >= limit) {
            throw new ProductLimitError(limit);
        }
        await db.products.add({
            ...normalize(input),
            id,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            serverId: null,
            ownerId: null,
        });
        await db.images.bulkAdd(
            images
                .slice(0, MAX_IMAGES)
                .map((blob, order) => ({ id: newId(), productId: id, blob, order, createdAt: now })),
        );
    });

    return id;
}

/**
 * 로그인하지 않았으면 사진을 더할 수 있는 만큼(물건당 1장, #388)을 넘겨 더하려 할 때 `PhotoLimitError` 를 던지고 아무것도 고치지 않는다.
 * 이미 2~3장을 담아 둔 기록은 지우거나 줄이지 않는다 — 더하는 것만 막고, 그대로 두고 다른 칸을 고치는 것은 된다.
 */
export async function updateProduct(id: string, input: ProductInput, changes: ImageChanges = {}): Promise<void> {
    const now = Date.now();
    const photoCap = currentAnonymousPhotoCap();

    await db.transaction("rw", db.products, db.images, async () => {
        const current = await db.products.get(id);
        if (!current || !isAlive(current)) throw new Error(`굿즈를 찾을 수 없습니다: ${id}`);

        await db.products.put({ ...current, ...normalize(input), updatedAt: now });

        if (changes.removeIds?.length) {
            await db.images
                .where("productId")
                .equals(id)
                .and((image) => changes.removeIds!.includes(image.id))
                .delete();
        }

        // 남은 사진 뒤에 새 사진을 붙이고 순서를 0부터 다시 매긴다
        const kept = await listImages(id);
        // 던지면 트랜잭션이 되돌려져 위에서 고친 칸과 지운 사진도 그대로 남는다
        if (photoCap !== undefined && (changes.add?.length ?? 0) > Math.max(0, photoCap - kept.length)) {
            throw new PhotoLimitError(photoCap);
        }
        const room = Math.max(0, MAX_IMAGES - kept.length);
        const added = (changes.add ?? [])
            .slice(0, room)
            .map((blob) => ({ id: newId(), productId: id, blob, order: 0, createdAt: now }));

        await db.images.bulkPut([...kept, ...added].map((image, order) => ({ ...image, order })));
    });
}

/** 메모 끝에 한 줄을 더한다. 이미 들어 있는 줄이면 그대로 둔다 — 같은 것을 두 번 눌러도 메모가 늘지 않게 */
export function addMemoLine(memo: string, line: string): string {
    const added = line.trim();
    if (!added || memo.includes(added)) return memo;
    return memo.trim() ? `${memo.trimEnd()}\n${added}` : added;
}

/** 다른 칸을 모르는 곳에서 몇 칸만 채울 때 넘기는 값(#277) */
export interface ProductFill {
    name: string;
    /** 넘기면 카테고리를 바꾼다 */
    category?: string;
    /** 넘기면 브랜드를 바꾼다 */
    brandName?: string;
    /** 넘기면 메모 끝에 한 줄을 더한다(addMemoLine) */
    memoLine?: string;
}

/**
 * 이름·카테고리·브랜드·메모만 채운다(#277) — 스티커 창에서 AI 가 알아본 것을 넣을 때처럼, 다른 칸을 모르는 곳에서 쓴다.
 * 넘기지 않은 칸과 나머지 칸은 그대로 둔다. 이름이 비었거나 없는·삭제된 물건이면 false 를 돌려주고 아무것도 바꾸지 않는다.
 */
export async function fillProduct(id: string, fill: ProductFill): Promise<boolean> {
    const name = fill.name.trim();
    if (!name) return false;
    const category = fill.category?.trim();
    const brandName = fill.brandName?.trim();
    return db.transaction("rw", db.products, async () => {
        const current = await db.products.get(id);
        if (!current || !isAlive(current)) return false;
        await db.products.update(id, {
            name,
            ...(category && { category }),
            ...(brandName && { brandName }),
            ...(fill.memoLine && { memo: addMemoLine(current.memo, fill.memoLine) }),
            updatedAt: Date.now(),
        });
        return true;
    });
}

/**
 * 동기화 때 서버에 삭제를 알릴 수 있도록 제품 기록은 남기고 deletedAt 만 찍는다.
 * 사진은 용량이 커서 바로 지운다.
 */
export async function deleteProduct(id: string): Promise<void> {
    const now = Date.now();
    await db.transaction("rw", db.products, db.images, async () => {
        await db.products.update(id, { deletedAt: now, updatedAt: now });
        await db.images.where("productId").equals(id).delete();
    });
}

/**
 * 사진에 오린 모양(누끼)을 붙인다. 같은 사진에 다시 오리면 바꾼다.
 * 물건의 updatedAt 도 올린다 — 백업 가져오기는 updatedAt 이 새로운 쪽을 남기므로, 올리지 않으면
 * 다른 기기에서 오린 모양이 합쳐지지 않는다.
 * 사진이 없거나 삭제된 물건의 사진이면 false 를 돌려주고 아무것도 바꾸지 않는다(오리는 사이에 지웠을 수 있다).
 */
export async function saveCutout(imageId: string, mask: Blob, method: ImageCutout["method"]): Promise<boolean> {
    const now = Date.now();
    return db.transaction("rw", db.products, db.images, async () => {
        const image = await db.images.get(imageId);
        const product = image && (await db.products.get(image.productId));
        if (!image || !product || !isAlive(product)) return false;
        await db.images.update(imageId, { cutout: { mask, method, createdAt: now } });
        await db.products.update(product.id, { updatedAt: now });
        return true;
    });
}

/** 오린 모양을 지워 원래 사진으로 돌린다. 없던 것이면 false */
export async function removeCutout(imageId: string): Promise<boolean> {
    const now = Date.now();
    return db.transaction("rw", db.products, db.images, async () => {
        const image = await db.images.get(imageId);
        const product = image && (await db.products.get(image.productId));
        if (!image?.cutout || !product || !isAlive(product)) return false;
        await db.images.update(imageId, { cutout: null });
        await db.products.update(product.id, { updatedAt: now });
        return true;
    });
}

/** 아직 어느 계정에도 올리지 않은 기록. 오래된 것부터, 삭제한 것은 빼고 */
export async function listPendingUploads(): Promise<Product[]> {
    const products = await db.products.orderBy("createdAt").toArray();
    return products.filter((product) => isAlive(product) && product.ownerId === null);
}

/**
 * 계정에 올렸다고 표시한다. 이미 표시된 기록은 그대로 둔다.
 * updatedAt 은 올리지 않는다 — 사용자가 고친 것이 아니고, 백업 가져오기가 이 시각으로 어느 쪽을 남길지 정한다.
 */
export async function markUploaded(ids: readonly string[], userIdx: number): Promise<void> {
    await db.products
        .where("id")
        .anyOf([...ids])
        .modify((product) => {
            if (product.ownerId === null) product.ownerId = userIdx;
        });
}

/** 한 건의 가치 — 1개당 가격 × 수량 */
export function productValue(product: Pick<Product, "price" | "count">): number {
    return product.price * product.count;
}
