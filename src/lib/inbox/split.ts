/*
 * 사진 한 장의 여러 굿즈를 물건마다 따로 담는다(#495). 후보를 찾는 것은 lib/cutout/goods.ts 가 하고,
 * 여기서는 고른 후보마다 사진을 잘라 오린 모양을 만들고, 대기함에서 원래 항목을 새 항목들로 한 번에 바꾼다.
 */

import { saliencyOf, isUsableCutout } from "@/lib/cutout/engine";
import { overlapRatio, regionMask, regionOf, type Found, type Region } from "@/lib/cutout/goods";
import { coverage, keepSoft, type Mask } from "@/lib/cutout/mask";
import { loadToCanvas, maskToPng } from "@/lib/cutout/render";
import { inbox, type InboxItem } from "@/lib/db/inbox";
import { newId } from "@/lib/db/products";
import { JPEG_QUALITY, loadImage } from "@/lib/image";

/** 모델이 잘라 낸 사진에서 다시 본 모양이 처음 찾은 후보와 이만큼은 겹쳐야 쓴다. 아니면 처음 찾은 모양을 그대로 쓴다 */
const MIN_OVERLAP = 0.6;

/**
 * 나눈 물건 하나의 대기 항목. 이름은 비워 둔다 — 원래 사진에 적은 이름이 어느 물건의 것인지 알 수 없다.
 * 값·구매일은 사진 전체에 정해 둔 것이라 모두 이어받는다. 중복 확인용 해시는 첫째에만 둔다(같은 사진을 다시 고르면 알리려고).
 * 바코드와 AI가 채운 것은 사진 전체에서 읽은 것이라 물건마다 맞지 않아 넘기지 않는다.
 */
export function splitItem(
    source: InboxItem,
    piece: { id: string; photo: Blob; mask: Blob | null },
    index: number,
): InboxItem {
    return {
        id: piece.id,
        photo: piece.photo,
        name: "",
        // 대기함은 넣은 시각 순서로 보인다 — 원래 자리 바로 뒤에 차례로 놓는다
        addedAt: source.addedAt + index * 0.001,
        addedDay: source.addedDay,
        ...(source.price && { price: source.price }),
        ...(source.purchaseDate && { purchaseDate: source.purchaseDate }),
        ...(index === 0 && source.hash && { hash: source.hash }),
        ...(piece.mask ? { mask: piece.mask } : { uncut: true }),
    };
}

/** 마스크(0~1)의 물건인 곳만 1로 */
const hard = (mask: Mask): Mask => ({ ...mask, data: mask.data.map((value) => (value >= 0.5 ? 1 : 0)) });

/** 잘라 낸 사진에서 물건 모양을 다듬는다. 다듬은 것이 처음 찾은 것과 많이 다르면 처음 것을 쓴다 */
async function refinedMask(crop: Blob, found: Found, id: number, region: Region): Promise<Mask> {
    const work = await loadToCanvas(crop);
    const first = regionMask(found, id, region, work.width, work.height);
    try {
        // 잘라 낸 사진은 물건이 크게 차지해 모델이 더 자세히 본다. 처음 찾은 자리 둘레만 믿는다
        const soft = await saliencyOf(work);
        const refined = keepSoft(soft, hard(first), Math.max(2, Math.round(Math.max(work.width, work.height) * 0.01)));
        if (isUsableCutout(coverage(refined)) && overlapRatio(refined, first) >= MIN_OVERLAP) return refined;
    } catch {
        // 다듬지 못해도 처음 찾은 모양으로 담는다
    }
    return first;
}

/** 후보를 찾은 사진(`source.photo`)에서 `ids` 의 물건마다 잘라 낸 사진과 오린 모양으로 새 대기 항목을 만든다 */
export async function buildSplitItems(
    source: InboxItem,
    found: Found,
    ids: readonly number[],
    onProgress?: (done: number, total: number) => void,
): Promise<InboxItem[]> {
    // 읽는 순서로 — 화면의 번호 순서대로 대기 목록에 놓는다
    const chosen = found.candidates.filter((candidate) => ids.includes(candidate.id));
    const url = URL.createObjectURL(source.photo);
    try {
        const image = await loadImage(url);
        const items: InboxItem[] = [];
        for (const [index, candidate] of chosen.entries()) {
            onProgress?.(index, chosen.length);
            const region = regionOf(found, candidate);
            const sx = Math.round(region.x * image.naturalWidth);
            const sy = Math.round(region.y * image.naturalHeight);
            const sw = Math.max(1, Math.min(image.naturalWidth - sx, Math.round(region.width * image.naturalWidth)));
            const sh = Math.max(1, Math.min(image.naturalHeight - sy, Math.round(region.height * image.naturalHeight)));
            const canvas = document.createElement("canvas");
            canvas.width = sw;
            canvas.height = sh;
            const context = canvas.getContext("2d");
            if (!context) throw new Error("캔버스를 쓸 수 없어요");
            // 투명한 PNG 가 JPEG 로 바뀌며 검게 칠해지지 않도록 바탕을 먼저 깐다
            context.fillStyle = "#ffffff";
            context.fillRect(0, 0, sw, sh);
            context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
            const photo = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob(
                    (blob) => (blob ? resolve(blob) : reject(new Error("사진을 만들지 못했어요"))),
                    "image/jpeg",
                    JPEG_QUALITY,
                ),
            );
            const mask = await refinedMask(photo, found, candidate.id, region);
            items.push(splitItem(source, { id: newId(), photo, mask: await maskToPng(mask) }, index));
        }
        onProgress?.(chosen.length, chosen.length);
        return items;
    } finally {
        URL.revokeObjectURL(url);
    }
}

/**
 * 대기함에서 원래 항목을 새 항목들로 한 번에 바꾼다. 한 번의 쓰기라서 중간에 끊겨도 원래 사진이 사라지거나
 * 새 항목만 남아 둘로 보이는 일이 없다.
 */
export async function replaceInboxItem(oldId: string, items: readonly InboxItem[]): Promise<void> {
    await inbox.transaction("rw", inbox.items, async () => {
        await inbox.items.bulkPut([...items]);
        await inbox.items.delete(oldId);
    });
}
