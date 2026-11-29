import { loadImage } from "@/lib/image";

import { cropMask, dilate, maskBox, resizeMask, stickerWidths, type Mask } from "./mask";

/*
 * 누끼(결정 기록 0010) — 캔버스로 사진을 읽고, 마스크로 오리고, 스티커를 그린다.
 * 브라우저에서만 돈다. 모양 계산은 mask.ts 의 순수 함수가 맡는다.
 */

/** 모델과 계산에 쓰는 사진의 긴 변(px). 저장된 사진(긴 변 1280)보다 조금 작게 둬 휴대폰에서도 버티게 한다 */
export const WORK_EDGE = 1024;

const INK = [28, 27, 25] as const; // tailwind 의 ink #1c1b19
const PAPER = [255, 255, 255] as const;

function canvasOf(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("캔버스를 쓸 수 없어요");
    return context;
}

/** 사진을 긴 변 WORK_EDGE 로 줄여 캔버스에 그린다. 투명한 PNG 는 투명한 채로 둔다(바탕을 칠하지 않는다) */
export async function loadToCanvas(blob: Blob, maxEdge = WORK_EDGE): Promise<HTMLCanvasElement> {
    const url = URL.createObjectURL(blob);
    try {
        const image = await loadImage(url);
        const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = canvasOf(Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale));
        context2d(canvas).drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas;
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function readRgba(canvas: HTMLCanvasElement): Uint8ClampedArray {
    return context2d(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
}

/** 한 가지 색을 마스크 모양대로 칠한 캔버스 */
function fillCanvas(mask: Mask, color: readonly number[], alpha = 1): HTMLCanvasElement {
    const canvas = canvasOf(mask.width, mask.height);
    const context = context2d(canvas);
    const image = context.createImageData(mask.width, mask.height);
    for (let i = 0; i < mask.data.length; i++) {
        image.data[i * 4] = color[0];
        image.data[i * 4 + 1] = color[1];
        image.data[i * 4 + 2] = color[2];
        image.data[i * 4 + 3] = Math.round(mask.data[i] * alpha * 255);
    }
    context.putImageData(image, 0, 0);
    return canvas;
}

/** 사진 위에 덮어 보여 줄 반투명 먹색 — 어디를 물건으로 봤는지 */
export function overlayCanvas(mask: Mask): HTMLCanvasElement {
    return fillCanvas(mask, INK, 0.45);
}

/** 마스크 밖을 투명하게 한 사진 */
export function cutoutCanvas(source: HTMLCanvasElement, mask: Mask): HTMLCanvasElement {
    const canvas = canvasOf(source.width, source.height);
    const context = context2d(canvas);
    const image = context2d(source).getImageData(0, 0, source.width, source.height);
    for (let i = 0; i < mask.data.length; i++) image.data[i * 4 + 3] = Math.round(image.data[i * 4 + 3] * mask.data[i]);
    context.putImageData(image, 0, 0);
    return canvas;
}

/**
 * 오린 물건에 흰 테두리와 먹선을 둘러 스티커로. 물건 크기에 꼭 맞게 잘라 돌려준다. 물건이 없으면 null.
 * 마스크는 사진과 크기가 같아야 한다.
 */
export function stickerCanvas(source: HTMLCanvasElement, mask: Mask): HTMLCanvasElement | null {
    const box = maskBox(mask);
    if (!box) return null;
    const { border, ink } = stickerWidths(box);
    const pad = border + ink + 2;
    const local = cropMask(mask, box, pad);

    const canvas = canvasOf(local.width, local.height);
    const context = context2d(canvas);
    context.drawImage(fillCanvas(dilate(local, border + ink), INK), 0, 0);
    context.drawImage(fillCanvas(dilate(local, border), PAPER), 0, 0);
    context.drawImage(cutoutCanvas(source, mask), box.x, box.y, box.width, box.height, pad, pad, box.width, box.height);
    return canvas;
}

export function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("그림을 만들지 못했어요"))), "image/png"),
    );
}

/**
 * 저장하는 마스크의 긴 변(px). 자동 모델은 320px 로 보므로 이보다 크게 둘 까닭이 없다.
 * 1024px 그대로 두면 45~104KB(사진의 절반 가까이)였다 — 그릴 때 사진 크기로 다시 늘린다(pngToMask).
 */
export const MASK_EDGE = 512;

/**
 * 마스크를 저장할 PNG 로. 흰색에 마스크 값을 투명도로 넣는다 — 이 PNG 를 그대로 겹쳐 봐도 모양이 보인다.
 * 긴 변을 MASK_EDGE 로 줄인다. 사진 기록의 cutout.mask 에 이 Blob 을 둔다(#260).
 */
export function maskToPng(mask: Mask): Promise<Blob> {
    const scale = Math.min(1, MASK_EDGE / Math.max(mask.width, mask.height));
    const sized = scale < 1 ? resizeMask(mask, Math.round(mask.width * scale), Math.round(mask.height * scale)) : mask;
    return toPngBlob(fillCanvas(sized, PAPER));
}

/** 저장해 둔 마스크 PNG 를 `width`×`height` 마스크로 읽는다. 크기가 다르면 브라우저가 늘리거나 줄인다 */
export async function pngToMask(png: Blob, width: number, height: number): Promise<Mask> {
    const canvas = await loadToCanvas(png, Number.POSITIVE_INFINITY);
    const sized = canvasOf(width, height);
    context2d(sized).drawImage(canvas, 0, 0, width, height);
    const rgba = readRgba(sized);
    const data = new Float32Array(width * height);
    for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4 + 3] / 255;
    return { width, height, data };
}

/**
 * 저장된 사진과 마스크로 스티커를 그린다. 물건이 없으면 null.
 * `maxEdge` 로 사진을 줄여 그린다 — 목록의 썸네일은 작게 그려야 빠르다(#269).
 */
export async function stickerFromStored(
    photo: Blob,
    maskPng: Blob,
    maxEdge = WORK_EDGE,
): Promise<HTMLCanvasElement | null> {
    const source = await loadToCanvas(photo, maxEdge);
    return stickerCanvas(source, await pngToMask(maskPng, source.width, source.height));
}

/**
 * AI 에게 보여 줄 그림(#277) — 물건만 남기고 배경을 흰색으로 지운 JPEG. 물건이 없으면 null.
 * 물건 크기에 맞게 자르고 긴 변을 `maxEdge` 로 줄인다. 스티커의 흰 테두리·먹선은 넣지 않는다.
 * 마스크는 반으로 딱 잘라 쓴다 — 흐린 가장자리를 그대로 쓰면 배경이 옅게 비쳐 나간다.
 * JPEG 로 다시 그리므로 사진의 위치 정보(EXIF)는 들어가지 않는다.
 */
export async function cutoutForAi(photo: Blob, maskPng: Blob, maxEdge: number): Promise<Blob | null> {
    const source = await loadToCanvas(photo);
    const soft = await pngToMask(maskPng, source.width, source.height);
    const mask: Mask = { ...soft, data: soft.data.map((value) => (value >= 0.5 ? 1 : 0)) };
    const box = maskBox(mask);
    if (!box) return null;

    const scale = Math.min(1, maxEdge / Math.max(box.width, box.height));
    const canvas = canvasOf(Math.max(1, Math.round(box.width * scale)), Math.max(1, Math.round(box.height * scale)));
    const context = context2d(canvas);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
        cutoutCanvas(source, mask),
        box.x,
        box.y,
        box.width,
        box.height,
        0,
        0,
        canvas.width,
        canvas.height,
    );

    return new Promise((resolve, reject) =>
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("그림을 만들지 못했어요"))),
            "image/jpeg",
            0.85,
        ),
    );
}
