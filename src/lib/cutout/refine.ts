import { chamfer, createMask, dilate, keepSoft, labelComponents, resizeMask, type Box, type Mask } from "./mask";

/*
 * 누끼 다듬기(#380) — 자동 모델이 내놓은 모양을 굿즈에 맞게 고치는 순수 함수들.
 * 시험 화면에서 지금 방식과 견주어 나아지는 것만 앱에 붙인다(docs/experiments.md 의 E1). 화면과 떼어 두어 테스트로 확인한다.
 */

/** `box` 를 사방으로 `ratio` 만큼 넓혀 사진 안으로 자른다 */
export function expandBox(box: Box, ratio: number, width: number, height: number): Box {
    const padX = Math.round(box.width * ratio);
    const padY = Math.round(box.height * ratio);
    const x = Math.max(0, box.x - padX);
    const y = Math.max(0, box.y - padY);
    const right = Math.min(width, box.x + box.width + padX);
    const bottom = Math.min(height, box.y + box.height + padY);
    return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) };
}

/**
 * 사진의 한 부분(`box`)만 보고 얻은 마스크를 사진 전체 크기 마스크의 제자리에 넣는다. `box` 밖은 0.
 * `patch` 가 `box` 와 크기가 다르면(모델은 정사각형으로 내놓는다) `box` 크기로 늘린다.
 */
export function pasteMask(patch: Mask, box: Box, width: number, height: number): Mask {
    const out = createMask(width, height);
    const fitted =
        patch.width === box.width && patch.height === box.height ? patch : resizeMask(patch, box.width, box.height);
    for (let y = 0; y < box.height; y++) {
        for (let x = 0; x < box.width; x++) {
            out.data[(box.y + y) * width + box.x + x] = fitted.data[y * box.width + x];
        }
    }
    return out;
}

export interface KeepPiecesOptions {
    /** 가장 큰 덩어리에서 이 거리(화소) 안에 있는 조각은 남긴다 — 떨어져 보이는 고리·체인 */
    gap?: number;
    /** 가장 큰 덩어리의 이 비율 이상이면 멀리 있어도 남긴다 — 사진에 같이 찍힌 두 번째 물건 */
    largeShare?: number;
    /** 가까워도 이보다 작은 부스러기는 버린다. 사진 화소 수에 대한 비율 */
    minShare?: number;
}

/**
 * 가장 큰 덩어리 하나만 남기던 것을 넓힌다. 큰 덩어리 가까이 있는 작은 조각(체인, 고리)과, 큰 덩어리에 견줄 만한
 * 다른 덩어리(같이 찍힌 두 번째 물건)를 함께 남긴다. 나머지는 지금처럼 버린다.
 * 가장자리의 부드러움은 그대로 둔다.
 */
export function keepNearComponents(
    soft: Mask,
    { gap = 12, largeShare = 0.25, minShare = 0.0003 }: KeepPiecesOptions = {},
    threshold = 0.5,
): Mask {
    const { labels, sizes } = labelComponents(soft, threshold);
    let best = 0;
    for (let label = 1; label < sizes.length; label++) if (sizes[label] > sizes[best]) best = label;
    if (!best) return { ...soft, data: new Float32Array(soft.data.length) };

    const main = createMask(soft.width, soft.height);
    for (let i = 0; i < labels.length; i++) if (labels[i] === best) main.data[i] = 1;
    const near = dilate(main, gap);

    const keep = new Set<number>([best]);
    const minPixels = Math.max(8, soft.data.length * minShare);
    for (let label = 1; label < sizes.length; label++) {
        if (label !== best && sizes[label] >= sizes[best] * largeShare) keep.add(label);
    }
    for (let i = 0; i < labels.length; i++) {
        const label = labels[i];
        if (label && !keep.has(label) && near.data[i] > 0 && sizes[label] >= minPixels) keep.add(label);
    }

    const kept = createMask(soft.width, soft.height);
    for (let i = 0; i < labels.length; i++) if (keep.has(labels[i])) kept.data[i] = 1;
    return keepSoft(soft, kept, 2);
}

/**
 * 물건 안에 갇힌 작은 빈 곳을 메운다 — 모델이 놓친 구멍. 사진 가장자리와 이어진 배경은 건드리지 않는다.
 * 물건 넓이의 `maxShare` 이하인 구멍만 메운다(키링 고리 안쪽처럼 진짜 빈 곳이 클 때는 그대로 둔다).
 */
export function fillSmallHoles(mask: Mask, maxShare = 0.01, threshold = 0.5): Mask {
    const { width, height } = mask;
    const background = createMask(width, height);
    let objectArea = 0;
    for (let i = 0; i < mask.data.length; i++) {
        if (mask.data[i] >= threshold) objectArea += 1;
        else background.data[i] = 1;
    }

    const { labels, sizes } = labelComponents(background, 0.5);
    const outside = new Set<number>();
    const mark = (x: number, y: number) => {
        const label = labels[y * width + x];
        if (label) outside.add(label);
    };
    for (let x = 0; x < width; x++) {
        mark(x, 0);
        mark(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
        mark(0, y);
        mark(width - 1, y);
    }

    const limit = objectArea * maxShare;
    const out: Mask = { width, height, data: mask.data.slice() };
    for (let i = 0; i < labels.length; i++) {
        const label = labels[i];
        if (label && !outside.has(label) && sizes[label] <= limit) out.data[i] = 1;
    }
    return out;
}

/** 정사각 상자 평균(반지름 `radius`). 합계표를 써서 화소 수에 비례하는 시간만 든다 */
export function boxMean(source: Float32Array, width: number, height: number, radius: number): Float32Array {
    const stride = width + 1;
    const sum = new Float64Array(stride * (height + 1));
    for (let y = 0; y < height; y++) {
        let row = 0;
        for (let x = 0; x < width; x++) {
            row += source[y * width + x];
            sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
        }
    }
    const out = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
        const y0 = Math.max(0, y - radius);
        const y1 = Math.min(height, y + radius + 1);
        for (let x = 0; x < width; x++) {
            const x0 = Math.max(0, x - radius);
            const x1 = Math.min(width, x + radius + 1);
            const total = sum[y1 * stride + x1] - sum[y0 * stride + x1] - sum[y1 * stride + x0] + sum[y0 * stride + x0];
            out[y * width + x] = total / ((x1 - x0) * (y1 - y0));
        }
    }
    return out;
}

/**
 * 원본 사진의 밝기를 길잡이로 가장자리를 다듬는다(guided filter). 모델이 320px 로 보고 늘린 흐릿한 경계가
 * 사진의 실제 윤곽에 달라붙게 한다. 경계 근처(`radius` 안쪽·바깥쪽 띠)만 고치고 나머지는 그대로 둔다.
 * `rgba` 는 마스크와 같은 크기의 사진이다.
 */
export function guidedRefine(soft: Mask, rgba: Uint8ClampedArray, radius = 8, eps = 1e-3): Mask {
    const { width, height } = soft;
    const size = width * height;
    const guide = new Float32Array(size);
    for (let i = 0; i < size; i++) {
        guide[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
    }
    const product = (a: Float32Array, b: Float32Array) => a.map((value, i) => value * b[i]);

    const meanGuide = boxMean(guide, width, height, radius);
    const meanMask = boxMean(soft.data, width, height, radius);
    const meanGuideSquare = boxMean(product(guide, guide), width, height, radius);
    const meanGuideMask = boxMean(product(guide, soft.data), width, height, radius);

    const a = new Float32Array(size);
    const b = new Float32Array(size);
    for (let i = 0; i < size; i++) {
        const variance = meanGuideSquare[i] - meanGuide[i] * meanGuide[i];
        const covariance = meanGuideMask[i] - meanGuide[i] * meanMask[i];
        a[i] = covariance / (variance + eps);
        b[i] = meanMask[i] - a[i] * meanGuide[i];
    }
    const meanA = boxMean(a, width, height, radius);
    const meanB = boxMean(b, width, height, radius);

    // 경계 띠: 물건을 radius 만큼 불린 것에서, 물건 안쪽 radius 만큼을 뺀 곳
    const hard = soft.data.map((value) => (value >= 0.5 ? 1 : 0));
    const outer = dilate({ width, height, data: hard }, radius);
    const inverse = { width, height, data: hard.map((value) => 1 - value) };
    const inner = dilate(inverse, radius);

    const out = new Float32Array(size);
    for (let i = 0; i < size; i++) {
        const inBand = outer.data[i] > 0 && inner.data[i] > 0;
        out[i] = inBand ? Math.min(1, Math.max(0, meanA[i] * guide[i] + meanB[i])) : soft.data[i];
    }
    return { width, height, data: out };
}

/**
 * 물건 안에서 경계에서 가장 먼 점(가장 두꺼운 곳의 한가운데). 정규화 좌표(0~1)로 돌려준다. 물건이 없으면 null.
 * 사진 가장자리 밖은 배경으로 본다. 시험 화면이 "사람이 물건 몸통을 한 번 누른 것"을 흉내 낼 때 쓴다 —
 * 무게중심은 물건이 여럿이거나 가는 부분(체인)이 있으면 물건 밖이나 가는 곳에 떨어져서 쓰지 않는다.
 */
export function deepestPoint(mask: Mask, threshold = 0.5): { x: number; y: number } | null {
    const { width, height } = mask;
    const far = width + height;
    const distance = new Float32Array(width * height);
    for (let i = 0; i < distance.length; i++) distance[i] = mask.data[i] >= threshold ? far : 0;
    // 사진 가장자리에 닿은 물건 화소는 바깥(배경)에서 한 칸 떨어진 것으로 본다
    for (let x = 0; x < width; x++) {
        distance[x] = Math.min(distance[x], 1);
        distance[(height - 1) * width + x] = Math.min(distance[(height - 1) * width + x], 1);
    }
    for (let y = 0; y < height; y++) {
        distance[y * width] = Math.min(distance[y * width], 1);
        distance[y * width + width - 1] = Math.min(distance[y * width + width - 1], 1);
    }
    chamfer(distance, width, height);

    let best = 0;
    for (let i = 0; i < distance.length; i++) if (distance[i] > best) best = distance[i];
    if (best <= 0) return null;

    // 가장 두꺼운 곳이 한 줄로 이어져 있을 수 있다(네모 물건). 그 줄의 한가운데에 가장 가까운 점을 고른다
    const tied: number[] = [];
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < distance.length; i++) {
        if (distance[i] < best - 1e-3) continue;
        tied.push(i);
        sumX += i % width;
        sumY += Math.floor(i / width);
    }
    const cx = sumX / tied.length;
    const cy = sumY / tied.length;
    let bestAt = tied[0];
    let nearest = Infinity;
    for (const i of tied) {
        const d = ((i % width) - cx) ** 2 + (Math.floor(i / width) - cy) ** 2;
        if (d < nearest) {
            nearest = d;
            bestAt = i;
        }
    }
    return { x: ((bestAt % width) + 0.5) / width, y: (Math.floor(bestAt / width) + 0.5) / height };
}
