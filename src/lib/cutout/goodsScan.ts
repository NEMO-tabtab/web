import { saliencyOf } from "./engine";
import { GOODS_OPTIONS, findCandidates, type Found } from "./goods";
import { loadToCanvas } from "./render";

/*
 * 사진 한 장에서 찾은 물건 후보를 사진(Blob)마다 메모리에만 둔다(#495).
 * 빠른 등록이 사진을 오릴 때 같은 모델 실행에서 후보를 얻어 두면(autoCutoutAndGoods), 사용자가 나누기 창을 열 때
 * 모델을 다시 돌리지 않는다. 기기에 적지 않는다 — 화면을 벗어났다 돌아와 사진을 다시 읽으면 새 Blob 이라 다시 찾는다.
 */

const scans = new WeakMap<Blob, Found>();

/** 이미 찾아 둔 후보. 없으면 undefined */
export const cachedGoods = (photo: Blob): Found | undefined => scans.get(photo);

export function rememberGoods(photo: Blob, found: Found): void {
    scans.set(photo, found);
}

/** 사진에서 물건 후보를 찾는다. 이미 찾아 둔 사진이면 모델을 다시 돌리지 않는다. 준비되지 않았으면 모델을 먼저 준비한다 */
export async function scanGoods(photo: Blob): Promise<Found> {
    const known = scans.get(photo);
    if (known) return known;
    const found = findCandidates(await saliencyOf(await loadToCanvas(photo)), GOODS_OPTIONS);
    scans.set(photo, found);
    return found;
}
