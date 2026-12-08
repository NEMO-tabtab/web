import type { Mask } from "@/lib/cutout/mask";
import { overlayCanvas, stickerCanvas } from "@/lib/cutout/render";

/*
 * 시험 화면에 보일 작은 그림(#380). 큰 캔버스를 사진마다·방법마다 들고 있으면 휴대폰에서 메모리가 모자라므로,
 * 만들자마자 작은 그림 주소(data URL)로 바꿔 두고 캔버스는 버린다.
 */

const EDGE = 240;

/** 긴 변을 `edge` 로 줄인 새 캔버스. `background` 가 있으면 그 색으로 먼저 칠한다 */
function scaled(source: HTMLCanvasElement, edge = EDGE, background?: string): HTMLCanvasElement {
    const ratio = Math.min(1, edge / Math.max(source.width, source.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * ratio));
    canvas.height = Math.max(1, Math.round(source.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("캔버스를 쓸 수 없어요");
    if (background) {
        context.fillStyle = background;
        context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
}

export const photoThumb = (source: HTMLCanvasElement): string => scaled(source).toDataURL("image/jpeg", 0.8);

/** 사진 위에 물건으로 본 곳을 먹색으로 덮어 보여 준다 */
export function overlayThumb(source: HTMLCanvasElement, mask: Mask): string {
    const merged = document.createElement("canvas");
    merged.width = source.width;
    merged.height = source.height;
    const context = merged.getContext("2d");
    if (!context) throw new Error("캔버스를 쓸 수 없어요");
    context.drawImage(source, 0, 0);
    context.drawImage(overlayCanvas(mask), 0, 0);
    return scaled(merged).toDataURL("image/jpeg", 0.8);
}

/** 오린 물건을 스티커로 — 가장자리가 어떻게 보이는지 본다. 물건이 없으면 빈 칸 */
export function stickerThumb(source: HTMLCanvasElement, mask: Mask): string {
    const sticker = stickerCanvas(source, mask);
    if (!sticker) return scaled(source, 8, "#e8e4da").toDataURL("image/png");
    return scaled(sticker, EDGE, "#e8e4da").toDataURL("image/png");
}
