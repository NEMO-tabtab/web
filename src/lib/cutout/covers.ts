import { getCoverImage, saveCutout } from "@/lib/db/products";

import { autoCutout, isCutterReady, type AutoCutout } from "./engine";
import { rememberFailed } from "./pending";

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
    /** 쓸 만하게 오리지 못한 사진 — "한꺼번에 오리기"가 다시 세지 않게 적어 둔다(#270) */
    onFail?: (imageId: string) => void;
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
    const { onEach, onFail, signal, cut = autoCutout } = options;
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
        if (signal?.aborted) continue;
        if (!result) {
            onFail?.(cover.id);
            continue;
        }
        if (!(await saveCutout(cover.id, result.png, "auto"))) continue;
        onEach?.({ productId, imageId: cover.id, photo: cover.blob, mask: result.png, fresh: true });
        count += 1;
    }
    return count;
}

/** 대기함에서 미리 오려 둔 모양을 대표 사진에 붙인다(#293). 사진이 없거나 이미 오린 모양이 있으면 그대로 둔다 */
export async function saveCoverCutout(productId: string, mask: Blob): Promise<void> {
    const cover = await getCoverImage(productId);
    if (cover && !cover.cutout) await saveCutout(cover.id, mask, "auto");
}

/**
 * 보통 등록·수정을 저장한 뒤 대표 사진을 오린다(#270). 이 기기에서 모델을 받은 적이 있을 때만 — 묻지 않고 받지 않는다.
 * 기다리지 않는다. 앱은 한 페이지라 목록으로 옮겨 가도 이어서 돌고, 다 오리면 목록의 카드가 스티커로 바뀐다(#269).
 */
export function cutOutLater(productIds: string[]): void {
    void (async () => {
        if (!(await isCutterReady())) return;
        await cutOutCovers(productIds, { onFail: (imageId) => rememberFailed(imageId) });
    })().catch(() => {
        // 일부러 알리지 않는다 — 저장은 이미 끝났고, 못 오리면 목록에 사진이 그대로 보일 뿐이다.
        // 목록 위의 "한꺼번에 오리기"로 다시 해 볼 수 있다
    });
}
