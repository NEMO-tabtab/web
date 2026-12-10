/*
 * 꾹 누른 곳의 물건을 '떠오를 모양'으로 바꾸는 계산(#462). 화면과 떼어 두어 테스트로 확인한다.
 * 모양은 MobileSAM 이 누른 점 하나로 낸 후보(부분 → 전체)에서 고른다.
 */

import { componentsAt, coverage, maskBox, type Box, type Mask } from "@/lib/cutout/mask";
import { samCutoutMask } from "@/lib/cutout/mobileSam";
import { fillSmallHoles } from "@/lib/cutout/refine";

/** 사진 안의 자리. 가로·세로를 0~1 로 */
export interface Spot {
    x: number;
    y: number;
}

/** 이보다 작게 잡히면 오린 것이 없는 것과 같다(사진 넓이의 0.3%) */
export const MIN_COVERAGE = 0.003;
/** 이보다 크게 잡히면 물건이 아니라 바탕까지 통째로 잡은 것으로 본다 */
export const MAX_COVERAGE = 0.92;

/** 모델이 이 정도는 맞다고 본 모양부터 고른다. 시험 사진에서 키링 전체가 0.84였다(0.85로 두면 안의 그림만 잡힌다) */
export const MIN_IOU = 0.8;

/** 사진 가장자리 세 곳 이상에 닿으면 물건이 아니라 바탕(벽·책상·천)으로 본다. 시험 사진에서 바탕을 누른 모양이 모두 그랬다 */
export function isBackground(mask: Mask): boolean {
    const box = maskBox(mask);
    if (!box) return false;
    const touched = [
        box.x <= 2,
        box.y <= 2,
        box.x + box.width >= mask.width - 2,
        box.y + box.height >= mask.height - 2,
    ];
    return touched.filter(Boolean).length >= 3;
}

/**
 * 후보 하나를 떠오를 모양으로. 누른 곳이 든 덩어리만 남겨 멀리 떨어진 부스러기를 치우고, 안의 작은 구멍을 메우고,
 * 가장자리를 앱의 누끼와 같게 다듬는다. 물건으로 보기 어려우면(너무 작거나, 사진 거의 전체이거나, 바탕이면) null.
 */
export function liftMask(candidate: Mask, spot: Spot): Mask | null {
    const piece = componentsAt(candidate, [spot]);
    const area = coverage(piece);
    if (area < MIN_COVERAGE || area > MAX_COVERAGE || isBackground(piece)) return null;
    return samCutoutMask(fillSmallHoles(piece, 0.02));
}

/**
 * 꾹 눌렀을 때 떠올릴 모양. 아이폰처럼 부분보다 물건 전체가 나오게, 모델이 어느 정도 맞다고 본 것 가운데 큰 것부터 본다.
 * 그런 것이 없으면 맞다고 본 정도가 높은 것부터. 첫째 후보(한 개짜리 결과)는 다른 후보가 있으면 쓰지 않는다.
 * 어느 것도 물건으로 보기 어려우면 null — 바탕을 눌렀다.
 */
export function pickLift(
    candidates: readonly Mask[],
    ious: readonly number[],
    spot: Spot,
): { index: number; mask: Mask } | null {
    const all = candidates.map((_, index) => index);
    const pool = all.length > 1 ? all.slice(1) : all;
    const area = candidates.map((mask) => coverage(mask));
    const sure = pool.filter((i) => ious[i] >= MIN_IOU).sort((a, b) => area[b] - area[a]);
    const unsure = pool.filter((i) => ious[i] < MIN_IOU).sort((a, b) => ious[b] - ious[a]);
    for (const index of [...sure, ...unsure]) {
        const mask = liftMask(candidates[index], spot);
        if (mask) return { index, mask };
    }
    return null;
}

/** 후보 번호를 작은 것부터 큰 것까지 — '더 작게·더 크게'로 오갈 순서 */
export function bySize(candidates: readonly Mask[]): number[] {
    return candidates
        .map((mask, index) => ({ index, area: coverage(mask) }))
        .sort((a, b) => a.area - b.area)
        .map((entry) => entry.index);
}

/**
 * `order` 에서 `from` 다음(`step` 이 1)이나 앞(-1)의 후보 가운데, 지금 보이는 것과 넓이가 눈에 띄게 다른 첫 번째.
 * 없으면 null. 모델은 거의 같은 모양을 두 번 내기도 해서, 눌러도 안 바뀌는 것처럼 보이지 않게 한다.
 */
export function nextShape(
    candidates: readonly Mask[],
    order: readonly number[],
    from: number,
    step: 1 | -1,
    spot: Spot,
): { index: number; mask: Mask } | null {
    const current = liftMask(candidates[from], spot);
    const currentArea = current ? coverage(current) : 0;
    for (let at = order.indexOf(from) + step; at >= 0 && at < order.length; at += step) {
        const mask = liftMask(candidates[order[at]], spot);
        if (mask && Math.abs(coverage(mask) - currentArea) > currentArea * 0.08) return { index: order[at], mask };
    }
    return null;
}

/**
 * 스티커 그림(물건 크기에 테두리를 두른 것)을 사진 위의 제자리에 놓을 위치. 값은 사진 너비·높이에 대한 비율이다.
 * 스티커는 물건의 사각형(`box`)에 사방으로 같은 여백을 둔 크기다(render.ts 의 stickerCanvas).
 */
export function placeSticker(
    box: Box,
    sticker: { width: number; height: number },
    photo: { width: number; height: number },
): { left: number; top: number; width: number; height: number } {
    const padX = (sticker.width - box.width) / 2;
    const padY = (sticker.height - box.height) / 2;
    return {
        left: (box.x - padX) / photo.width,
        top: (box.y - padY) / photo.height,
        width: sticker.width / photo.width,
        height: sticker.height / photo.height,
    };
}
