import { createMask, dilate, resizeMask, type Mask } from "@/lib/cutout/mask";

/*
 * 누끼 점수(#380). 정답 모양과 견주어 얼마나 맞는지 잰다. 순수 함수라 가짜 마스크로 테스트한다.
 */

/** 두 마스크를 같은 크기로 맞춘다. 정답이 다른 크기(저장된 512px 등)면 예측 크기로 늘리거나 줄인다 */
export function sameSize(truth: Mask, like: Mask): Mask {
    return truth.width === like.width && truth.height === like.height
        ? truth
        : resizeMask(truth, like.width, like.height);
}

/**
 * 겹치는 정도(IoU) — 둘 다 물건으로 본 넓이 ÷ 어느 한쪽이라도 물건으로 본 넓이. 0~1, 클수록 좋다.
 * 둘 다 비었으면 1, 한쪽만 비었으면 0.
 */
export function iou(predicted: Mask, truth: Mask, threshold = 0.5): number {
    const expected = sameSize(truth, predicted);
    let both = 0;
    let either = 0;
    for (let i = 0; i < predicted.data.length; i++) {
        const a = predicted.data[i] >= threshold;
        const b = expected.data[i] >= threshold;
        if (a && b) both += 1;
        if (a || b) either += 1;
    }
    return either === 0 ? 1 : both / either;
}

/** 물건의 가장자리 화소(위아래좌우 중 하나가 배경이거나 사진 밖인 물건 화소) */
export function boundaryOf(mask: Mask, threshold = 0.5): Mask {
    const { width, height } = mask;
    const out = createMask(width, height);
    const on = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < width && y < height && mask.data[y * width + x] >= threshold;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!on(x, y)) continue;
            if (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)) out.data[y * width + x] = 1;
        }
    }
    return out;
}

/**
 * 가장자리가 맞는 정도(F값) — 예측한 가장자리가 정답 가장자리에서 `tolerance` 화소 안에 있는 비율(정밀도)과,
 * 정답 가장자리가 예측 가장자리에서 그 안에 있는 비율(재현율)의 조화평균. 0~1, 클수록 좋다.
 * IoU 는 큰 물건에서 가장자리가 조금 어긋나도 높게 나오므로, 가장자리 품질은 이것으로 따로 본다.
 */
export function boundaryF(predicted: Mask, truth: Mask, tolerance = 2, threshold = 0.5): number {
    const expected = sameSize(truth, predicted);
    const a = boundaryOf(predicted, threshold);
    const b = boundaryOf(expected, threshold);
    const count = (mask: Mask) => mask.data.reduce((sum, value) => sum + (value > 0 ? 1 : 0), 0);
    const total = { a: count(a), b: count(b) };
    if (total.a === 0 && total.b === 0) return 1;
    if (total.a === 0 || total.b === 0) return 0;

    const nearA = dilate(a, tolerance);
    const nearB = dilate(b, tolerance);
    let precise = 0;
    let recalled = 0;
    for (let i = 0; i < a.data.length; i++) {
        if (a.data[i] > 0 && nearB.data[i] > 0) precise += 1;
        if (b.data[i] > 0 && nearA.data[i] > 0) recalled += 1;
    }
    const precision = precise / total.a;
    const recall = recalled / total.b;
    return precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
}
