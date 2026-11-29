import { getCoverImage, saveCutout } from "@/lib/db/products";

import { autoCutout, type AutoCutout } from "./engine";

/*
 * 방금 등록한 물건들의 대표 사진을 오려 저장한다(#262, 결정 기록 0010).
 * 화면이 저장소를 직접 쓰지 않도록(K1) 읽기·오리기·저장을 여기서 묶는다.
 */

export interface CoverCutout {
    productId: string;
    /** 대표 사진의 id — 누끼 고치기(#263)가 이 사진을 고친다 */
    imageId: string;
    /** 대표 사진 */
    photo: Blob;
    /** 오린 모양(마스크 PNG) */
    mask: Blob;
    /** 이번에 새로 오렸는가. 이미 오려 둔 것을 썼으면 false */
    fresh: boolean;
}

export interface CutOutOptions {
    /** 하나 오릴 때마다 — 화면이 하나씩 띄운다 */
    onEach?: (cutout: CoverCutout) => void;
    /** 화면을 떠나거나 새로 등록하면 남은 것은 오리지 않는다 */
    signal?: AbortSignal;
    /** 오리는 함수. 테스트에서 바꿔 끼운다 */
    cut?: (photo: Blob) => Promise<Pick<AutoCutout, "png"> | null>;
}

/**
 * 물건마다 대표 사진을 하나씩 오려 사진 기록에 저장한다. 오린 수를 돌려준다.
 * - 이미 오려 둔 사진은 다시 오리지 않고 그것을 쓴다(손으로 고친 것을 덮지 않는다).
 * - 사진이 없거나, 쓸 만하게 오리지 못했거나, 그 사이에 지운 물건은 건너뛴다.
 * - 모델을 받거나 준비하다 실패하면(연결 끊김 등) 그대로 던진다 — 화면이 알리고 다시 해 볼 수 있게.
 */
export async function cutOutCovers(productIds: string[], options: CutOutOptions = {}): Promise<number> {
    const { onEach, signal, cut = autoCutout } = options;
    let count = 0;
    for (const productId of productIds) {
        if (signal?.aborted) break;
        const cover = await getCoverImage(productId);
        if (!cover) continue;
        if (cover.cutout) {
            onEach?.({ productId, imageId: cover.id, photo: cover.blob, mask: cover.cutout.mask, fresh: false });
            count += 1;
            continue;
        }
        const result = await cut(cover.blob);
        if (!result || signal?.aborted) continue;
        if (!(await saveCutout(cover.id, result.png, "auto"))) continue;
        onEach?.({ productId, imageId: cover.id, photo: cover.blob, mask: result.png, fresh: true });
        count += 1;
    }
    return count;
}
