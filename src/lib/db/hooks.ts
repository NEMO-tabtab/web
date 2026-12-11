"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import type { Product, ProductImage, Wish } from "./index";
import { countInboxItems, listInboxItems, readInboxCommon, type InboxCommon, type InboxItem } from "./inbox";
import { getCoverImage, getProduct, listImages, listPendingUploads, listProducts } from "./products";
import { getWish, listWishes } from "./wishes";

/*
 * 화면은 이 훅들로만 데이터를 읽는다. useLiveQuery 라서 어느 화면에서 등록·수정·삭제하든
 * 열려 있는 다른 화면(홈 합계, 목록, 분석)이 저절로 다시 그려진다.
 * 반환값 undefined 는 "아직 읽는 중" 이다.
 */

export function useProducts(): Product[] | undefined {
    return useLiveQuery(listProducts, []);
}

/** undefined = 읽는 중, null = 없음(삭제됐거나 잘못된 id) */
export function useProduct(id: string | null | undefined): Product | null | undefined {
    return useLiveQuery(async () => (id ? ((await getProduct(id)) ?? null) : null), [id]);
}

export function useProductImages(productId: string | null | undefined): ProductImage[] | undefined {
    return useLiveQuery(async () => (productId ? listImages(productId) : []), [productId]);
}

export function useWishes(): Wish[] | undefined {
    return useLiveQuery(listWishes, []);
}

/** undefined = 읽는 중, null = 없음(지웠거나 잘못된 id) */
export function useWish(id: string | null | undefined): Wish | null | undefined {
    return useLiveQuery(async () => (id ? ((await getWish(id)) ?? null) : null), [id]);
}

/** 아직 계정에 올리지 않은 기록의 수. undefined = 읽는 중 */
export function usePendingUploadCount(): number | undefined {
    return useLiveQuery(async () => (await listPendingUploads()).length, []);
}

/** 등록 대기 중인 사진 수. 대기함을 못 읽는 기기에서는 0 — 홈이 이것 때문에 깨지지 않게 */
export function useInboxCount(): number | undefined {
    return useLiveQuery(() => countInboxItems().catch(() => 0), []);
}

export interface InboxSnapshot {
    items: InboxItem[];
    common: InboxCommon;
}

/**
 * 화면을 열 때의 대기함. undefined = 읽는 중. 계속 따라 읽지 않는다 — 그 뒤의 변화는 화면이 들고 있다.
 * 읽지 못하면(저장소를 못 여는 기기) 빈 대기함으로 시작한다. 사진을 담아 두지 못할 뿐 등록은 할 수 있다.
 */
export function useInboxSnapshot(): InboxSnapshot | undefined {
    const [snapshot, setSnapshot] = useState<InboxSnapshot>();
    useEffect(() => {
        let alive = true;
        Promise.all([listInboxItems(), readInboxCommon()])
            .then(([items, common]) => ({ items, common }))
            .catch(() => ({ items: [], common: { price: "", purchasePlace: "", seriesName: "" } }))
            .then((next) => {
                if (alive) setSnapshot(next);
            });
        return () => {
            alive = false;
        };
    }, []);
    return snapshot;
}

export interface ProductCover {
    product: Product;
    /** 대표 사진. 사진이 없는 물건이면 undefined */
    cover: ProductImage | undefined;
}

/** 물건마다 대표 사진을 함께 — 앱 색(src/lib/tint)이 사진에서 색을 뽑을 때 쓴다. 읽기만 한다 */
export function useProductCovers(): ProductCover[] | undefined {
    return useLiveQuery(async () => {
        const products = await listProducts();
        return Promise.all(products.map(async (product) => ({ product, cover: await getCoverImage(product.id) })));
    }, []);
}

/** Blob 을 화면에 붙일 URL 로 바꾸고, 쓰임이 끝나면 해제한다 */
export function useObjectUrl(blob: Blob | null | undefined): string | undefined {
    const [url, setUrl] = useState<string>();

    useEffect(() => {
        if (!blob) {
            setUrl(undefined);
            return;
        }
        const next = URL.createObjectURL(blob);
        setUrl(next);
        return () => URL.revokeObjectURL(next);
    }, [blob]);

    return url;
}

/** 대표 사진 URL. 사진이 없으면 undefined */
export function useCoverUrl(productId: string): string | undefined {
    const cover = useLiveQuery(() => getCoverImage(productId), [productId]);
    return useObjectUrl(cover?.blob);
}

/**
 * 대표 사진 기록 전체(오린 모양 포함). undefined = 읽는 중, null = 사진이 없음.
 * 누끼(결정 기록 0010)를 그릴 때 사진과 마스크를 함께 읽는다.
 */
export function useCoverImage(productId: string | null | undefined): ProductImage | null | undefined {
    return useLiveQuery(async () => (productId ? ((await getCoverImage(productId)) ?? null) : null), [productId]);
}
