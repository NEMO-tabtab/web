/*
 * 대기 중인 사진의 누끼(#293). 기기 안에서만 오린다(결정 기록 0010).
 * 오린 모양은 대기 항목에 두었다가 AI 에게 물을 때와 기록할 때 다시 쓴다 — 같은 사진을 두 번 오리지 않게.
 */

import { autoCutout, autoCutoutAndGoods, type AutoCutout, type CutoutAndGoods } from "@/lib/cutout/engine";
import { rememberGoods } from "@/lib/cutout/goodsScan";
import type { InboxItem } from "@/lib/db/inbox";

/** 아직 오려 보지 않은 사진인가. 남기지 않기로 한 사진은 오리지 않는다 */
export const needsCut = (item: InboxItem) => !item.mask && !item.uncut && item.keepPhoto !== false;

/**
 * 한 장을 오려 대기 항목에 적을 것을 돌려준다. 쓸 만하게 못 오렸으면 `uncut` — 다시 해 보지 않는다.
 * 오리는 도구를 받지 못하면 던진다.
 */
export async function cutInboxPhoto(
    photo: Blob,
    cut: (photo: Blob) => Promise<Pick<AutoCutout, "png"> | null> = autoCutout,
): Promise<Pick<InboxItem, "mask" | "uncut">> {
    const result = await cut(photo);
    return result ? { mask: result.png } : { uncut: true };
}

/**
 * `cutInboxPhoto` 와 같지만, 같은 모델 실행에서 사진 안의 물건 후보도 찾는다(#495).
 * 물건이 둘 이상이면 후보를 사진에 묶어 두고(나누기 창이 다시 찾지 않게) 그 수를 함께 돌려준다.
 */
export async function cutAndCountInboxPhoto(
    photo: Blob,
    run: (
        photo: Blob,
    ) => Promise<Pick<CutoutAndGoods, "found"> & { cutout: Pick<AutoCutout, "png"> | null }> = autoCutoutAndGoods,
): Promise<{ change: Pick<InboxItem, "mask" | "uncut">; goods: number }> {
    const { cutout, found } = await run(photo);
    const goods = found.candidates.length;
    if (goods >= 2) rememberGoods(photo, found);
    return { change: cutout ? { mask: cutout.png } : { uncut: true }, goods };
}
