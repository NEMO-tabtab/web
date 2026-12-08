import { loadToCanvas, readRgba } from "@/lib/cutout/render";
import type { Mask } from "@/lib/cutout/mask";

/*
 * 정답 모양 읽기(#380). 이 앱이 저장하는 모양은 "흰색 + 투명도가 물건"인 PNG 다. 다른 도구로 만든 흑백 그림
 * (흰색이 물건, 불투명)도 받을 수 있게, 투명한 곳이 하나라도 있으면 투명도를, 없으면 밝기를 모양으로 읽는다.
 */

export function truthFromRgba(rgba: Uint8ClampedArray, width: number, height: number): Mask {
    let hasTransparency = false;
    for (let i = 3; i < rgba.length; i += 4) {
        if (rgba[i] < 250) {
            hasTransparency = true;
            break;
        }
    }
    const data = new Float32Array(width * height);
    for (let i = 0; i < data.length; i++) {
        data[i] = hasTransparency ? rgba[i * 4 + 3] / 255 : rgba[i * 4] / 255;
    }
    return { width, height, data };
}

/** 정답 모양 파일을 `width`×`height` 마스크로 읽는다. 크기가 다르면 브라우저가 늘리거나 줄인다 */
export async function readTruthFile(file: Blob, width: number, height: number): Promise<Mask> {
    const canvas = await loadToCanvas(file, Number.POSITIVE_INFINITY);
    const sized = document.createElement("canvas");
    sized.width = width;
    sized.height = height;
    const context = sized.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("캔버스를 쓸 수 없어요");
    context.drawImage(canvas, 0, 0, width, height);
    return truthFromRgba(readRgba(sized), width, height);
}
