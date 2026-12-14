/** 저장할 사진의 긴 변 최대 길이(px). 물건이 작게 찍힌 사진도 오렸을 때 선명하도록 넉넉히 둔다(#481) */
export const MAX_EDGE = 2560;
/** 다시 구울 때의 JPEG 품질. 0.8 에서는 오린 물건의 가장자리와 글자가 뭉개졌다 */
export const JPEG_QUALITY = 0.9;
/** 이미 긴 변이 `MAX_EDGE` 안이면, 이 크기 이하인 파일은 다시 굽지 않고 원본 그대로 둔다. 캡처한 그림(PNG)이 JPEG 로 바뀌며 흐려지는 것을 막는다 */
export const KEEP_ORIGINAL_BYTES = 2 * 1024 * 1024;

export type CompressionPlan = { kind: "keep" } | { kind: "encode"; width: number; height: number; shrunk: boolean };

/** 사진을 어떻게 저장할지 정한다 — 그대로 둘지, 줄이거나 다시 구울지. 화면 그리기와 떼어 둬서 숫자만으로 시험한다 */
export function planCompression(size: { width: number; height: number; bytes: number }): CompressionPlan {
    const scale = Math.min(1, MAX_EDGE / Math.max(size.width, size.height));
    if (scale === 1 && size.bytes <= KEEP_ORIGINAL_BYTES) return { kind: "keep" };
    return {
        kind: "encode",
        width: Math.round(size.width * scale),
        height: Math.round(size.height * scale),
        shrunk: scale < 1,
    };
}

/**
 * 휴대폰 사진(수 MB)을 그대로 IndexedDB 에 넣으면 금방 저장 공간이 찬다.
 * 긴 변이 2560px 를 넘으면 그 길이로 줄이고, 큰 파일은 JPEG(품질 0.9)로 다시 굽는다. 이미 작은 그림은 그대로 둔다.
 * 실패하면(디코딩 불가 형식 등) 원본을 그대로 쓴다.
 *
 * createImageBitmap·OffscreenCanvas 대신 <img> + <canvas> 를 쓰는 이유: iOS Safari 구버전까지
 * 가장 넓게 동작하고, 최신 브라우저는 <img> 를 그릴 때 EXIF 회전을 알아서 반영한다.
 */
export async function compressImage(file: Blob): Promise<Blob> {
    const url = URL.createObjectURL(file);
    try {
        const image = await loadImage(url);
        const plan = planCompression({ width: image.naturalWidth, height: image.naturalHeight, bytes: file.size });
        if (plan.kind === "keep") return file;
        const { width, height } = plan;

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) return file;

        // 투명 PNG 가 JPEG 로 바뀌며 검게 칠해지지 않도록 바탕을 먼저 깐다
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);

        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
        if (!blob) return file;
        // 줄였다면 용량과 상관없이 줄인 쪽을 쓴다 — 해상도가 크면 파일이 작아도 그릴 때 메모리를 많이 쓴다
        if (plan.shrunk) return blob;
        // 줄이지 않고 다시 구운 것은 커질 수 있다 — 작은 쪽을 남긴다
        return blob.size < file.size ? blob : file;
    } catch {
        return file;
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("이미지를 읽지 못했습니다"));
        image.src = src;
    });
}
