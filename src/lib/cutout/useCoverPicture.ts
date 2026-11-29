"use client";

import { useEffect, useState } from "react";

import { useCoverImage, useObjectUrl } from "@/lib/db/hooks";

import { THUMB_EDGE, stickerCache, stickerKey } from "./stickerCache";

export interface CoverPicture {
    url: string;
    /** 누끼 스티커인가. 아니면 사진 — 스티커는 자르지 않고 통째로 담아야 한다 */
    sticker: boolean;
}

/**
 * 물건의 대표 그림(#269, 2026-11-29 사용자가 정함: 누끼가 있으면 스티커로).
 * 오린 물건은 누끼 스티커를, 아직 오리지 않은 물건은 사진을 돌려준다. 사진이 없으면 undefined.
 * 스티커는 썸네일 크기로 그려 기억해 두고, 다 그리기 전까지는 사진을 돌려준다.
 * 기록을 따라가므로 손으로 고치거나 지우면 바로 바뀐다.
 */
export function useCoverPicture(productId: string): CoverPicture | undefined {
    const cover = useCoverImage(productId);
    const photoUrl = useObjectUrl(cover?.blob);
    const [drawn, setDrawn] = useState<{ key: string; url: string | null } | null>(null);
    const key = cover?.cutout ? stickerKey({ ...cover, cutout: cover.cutout }, THUMB_EDGE) : null;

    useEffect(() => {
        if (!cover?.cutout || !key) return;
        let alive = true;
        void stickerCache.url({ ...cover, cutout: cover.cutout }).then((url) => {
            if (alive) setDrawn({ key, url });
        });
        return () => {
            alive = false;
        };
        // 기록이 바뀌어도 key(사진 id·오린 때)가 같으면 기억해 둔 것을 그대로 돌려받는다
    }, [cover, key]);

    if (key && drawn?.key === key && drawn.url) return { url: drawn.url, sticker: true };
    return photoUrl ? { url: photoUrl, sticker: false } : undefined;
}
