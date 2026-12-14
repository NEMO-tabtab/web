import type { Candidate, Found } from "./candidates";

/*
 * 후보를 화면에 그리는 일(#483). 계산은 candidates.ts 가 하고, 여기서는 캔버스에 색을 입히거나 후보 하나를 오려 그리기만 한다.
 */

/** 후보마다 다른 색 — 번호 순서대로 돌려 쓴다. 시험 화면에서 구별하려는 색이다 */
export const PALETTE: readonly [number, number, number][] = [
    [231, 76, 60],
    [52, 152, 219],
    [46, 174, 96],
    [243, 156, 18],
    [155, 89, 182],
    [26, 188, 156],
    [233, 30, 99],
    [121, 85, 72],
    [63, 81, 181],
    [139, 195, 74],
    [255, 87, 34],
    [0, 150, 136],
];

export const colorOf = (id: number): [number, number, number] => PALETTE[(id - 1) % PALETTE.length];
export const cssColorOf = (id: number): string => `rgb(${colorOf(id).join(", ")})`;

/** 고른 후보는 진하게, 뺀 후보는 옅게 색을 입힌 겹침 그림을 `canvas` 에 그린다(마스크와 같은 크기) */
export function paintOverlay(canvas: HTMLCanvasElement, found: Found, selected: ReadonlySet<number>): void {
    canvas.width = found.width;
    canvas.height = found.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    const image = context.createImageData(found.width, found.height);
    for (let i = 0; i < found.labels.length; i++) {
        const label = found.labels[i];
        if (!label) continue;
        const [r, g, b] = colorOf(label);
        const on = selected.has(label);
        image.data[i * 4] = on ? r : 120;
        image.data[i * 4 + 1] = on ? g : 120;
        image.data[i * 4 + 2] = on ? b : 120;
        image.data[i * 4 + 3] = on ? 140 : 70;
    }
    context.putImageData(image, 0, 0);
}

/**
 * 후보 하나를 사진에서 오려 `canvas` 에 그린다(긴 변 `edge`). 후보가 아닌 곳은 투명하다.
 * 이 후보 하나만 등록하면 어떤 모양이 되는지를 미리 보여 주려는 것이다.
 */
export function paintCutout(
    canvas: HTMLCanvasElement,
    source: HTMLCanvasElement,
    found: Found,
    candidate: Candidate,
    edge = 112,
): void {
    const { box } = candidate;
    const sx = source.width / found.width;
    const sy = source.height / found.height;
    const scale = Math.min(1, edge / Math.max(box.width * sx, box.height * sy));
    const width = Math.max(1, Math.round(box.width * sx * scale));
    const height = Math.max(1, Math.round(box.height * sy * scale));
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.drawImage(source, box.x * sx, box.y * sy, box.width * sx, box.height * sy, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    for (let y = 0; y < height; y++) {
        const my = box.y + Math.min(box.height - 1, Math.floor((y / height) * box.height));
        for (let x = 0; x < width; x++) {
            const mx = box.x + Math.min(box.width - 1, Math.floor((x / width) * box.width));
            if (found.labels[my * found.width + mx] !== candidate.id) image.data[(y * width + x) * 4 + 3] = 0;
        }
    }
    context.putImageData(image, 0, 0);
}
