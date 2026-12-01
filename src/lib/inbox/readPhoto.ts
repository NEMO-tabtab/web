/*
 * 담기 전의 원본 사진에서 읽는 것(#292) — 파일 해시와 상품 바코드. 둘 다 기기 안에서만 한다.
 */

import { createBarcodeDecoder, type BarcodeDecoder } from "@/lib/barcode/decoder";
import { isValidGtin } from "@/lib/barcode/scan";
import { loadImage } from "@/lib/image";

/** 바코드를 찾을 때의 긴 변(px). 원본 그대로는 느리고, 더 줄이면 가는 줄이 뭉개진다 */
const BARCODE_EDGE = 1600;

/** crypto.subtle 은 HTTPS·localhost 에만 있다. 없으면 던지고, 부르는 쪽은 해시 없이 담는다 */
export async function hashPhoto(photo: Blob): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-256", await photo.arrayBuffer());
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

let decoder: Promise<BarcodeDecoder> | null = null;

/**
 * 상품 바코드(EAN·UPC)만 돌려준다. 검증 숫자가 맞지 않거나 다른 형식이면 null —
 * 주문 화면의 운송장 바코드 같은 것을 상품 번호로 쓰지 않게.
 */
export async function readBarcodeFromPhoto(photo: Blob): Promise<string | null> {
    const url = URL.createObjectURL(photo);
    try {
        const image = await loadImage(url);
        const scale = Math.min(1, BARCODE_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return null;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        decoder ??= createBarcodeDecoder();
        const code = await (await decoder).decode(canvas);
        return code && isValidGtin(code) ? code : null;
    } finally {
        URL.revokeObjectURL(url);
    }
}
