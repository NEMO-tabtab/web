import type { ImageCutout, ProductImage } from "@/lib/db";

import { stickerFromStored, toPngBlob } from "./render";

/*
 * 목록·선반의 누끼 스티커(#269). 썸네일 크기로 그리고, 사진 id 와 오린 때로 기억해 다시 그리지 않는다.
 * 물건이 많은 목록을 열 때 화면이 버벅이지 않게 한 장씩 차례로 그린다.
 */

/** 목록 썸네일의 긴 변(px). 두 칸 그리드 카드가 휴대폰에서 약 170px 이니 고해상도 화면까지 넉넉하다 */
export const THUMB_EDGE = 384;
/** 기억해 둘 스티커 수. 넘치면 가장 먼저 그린 것부터 잊는다 */
export const MAX_KEPT = 300;

type Drawable = Pick<ProductImage, "id" | "blob"> & { cutout: Pick<ImageCutout, "mask" | "createdAt"> };

export interface StickerCacheDeps {
    /** 스티커 그림(PNG)을 만든다. 물건이 없으면 null */
    draw: (photo: Blob, mask: Blob, edge: number) => Promise<Blob | null>;
    createUrl: (blob: Blob) => string;
    revokeUrl: (url: string) => void;
}

const browserDeps: StickerCacheDeps = {
    draw: async (photo, mask, edge) => {
        const canvas = await stickerFromStored(photo, mask, edge);
        return canvas ? toPngBlob(canvas) : null;
    },
    createUrl: (blob) => URL.createObjectURL(blob),
    revokeUrl: (url) => URL.revokeObjectURL(url),
};

/** 같은 사진이라도 다시 오리면(오린 때가 바뀌면) 새로 그린다 */
export function stickerKey(image: Drawable, edge: number): string {
    return `${image.id}:${image.cutout.createdAt}:${edge}`;
}

/** 스티커 URL 을 기억하는 곳. 테스트에서 그리기와 URL 을 바꿔 끼울 수 있게 만든다 */
export function createStickerCache(deps: StickerCacheDeps = browserDeps, maxKept = MAX_KEPT) {
    /** 넣은 순서 = 그린 순서. 앞에서부터 잊는다 */
    const kept = new Map<string, Promise<string | null>>();
    let queue: Promise<unknown> = Promise.resolve();

    const forget = (key: string) => {
        const entry = kept.get(key);
        kept.delete(key);
        // 아직 그리는 중이면 다 그린 뒤에 놓아 준다
        void entry?.then((url) => url && deps.revokeUrl(url));
    };

    return {
        /** 썸네일 스티커의 URL. 그리지 못했으면 null — 이때는 기억하지 않아 다음에 다시 해 본다 */
        url(image: Drawable, edge = THUMB_EDGE): Promise<string | null> {
            const key = stickerKey(image, edge);
            const found = kept.get(key);
            if (found) {
                // 다시 쓴 것은 뒤로 보내 늦게 잊게 한다
                kept.delete(key);
                kept.set(key, found);
                return found;
            }
            const job = queue.then(async () => {
                const blob = await deps.draw(image.blob, image.cutout.mask, edge);
                return blob ? deps.createUrl(blob) : null;
            });
            // 하나가 실패해도 다음 것은 그린다
            queue = job.catch(() => undefined);
            const entry = job.then(
                (url) => {
                    if (url === null) kept.delete(key);
                    return url;
                },
                () => {
                    kept.delete(key);
                    return null;
                },
            );
            kept.set(key, entry);
            while (kept.size > maxKept) forget(kept.keys().next().value!);
            return entry;
        },
        size: () => kept.size,
    };
}

/** 앱 전체가 함께 쓰는 스티커 기억 */
export const stickerCache = createStickerCache();
