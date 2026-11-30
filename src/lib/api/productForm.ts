/*
 * 상품 등록(`POST /api/product`)의 multipart 본문. 상품이 하나든 여러 개든 같은 형식이다.
 *
 *   products[i].dto    상품 정보 JSON — **문자열**로 붙인다
 *   products[i].files  그 상품의 사진. 여러 장이면 같은 이름으로 여러 번, 없으면 생략
 *
 * `jsonPart()`(Blob)를 쓰지 않는다. Blob 은 파일 파트가 되어 서버가 400 을 낸다(2026-12-01 운영에서 확인).
 * 상품 수정(PUT)과 회원 가입은 예전처럼 `dto` + `jsonPart()` 다.
 */

export interface ProductUpload {
    product: unknown;
    images?: readonly Blob[];
}

const MB = 1024 * 1024;

export const PRODUCT_UPLOAD_LIMITS = {
    fileBytes: 10 * MB,
    requestBytes: 50 * MB,
    /** `dto` 하나, 사진 한 장이 각각 파트 하나다. 51개부터 500 이 난다(2026-12-01 운영에서 확인) */
    parts: 50,
} as const;

export const countParts = (item: ProductUpload) => 1 + (item.images?.length ?? 0);

export const countBytes = (item: ProductUpload) =>
    new Blob([JSON.stringify(item.product)]).size + (item.images ?? []).reduce((sum, image) => sum + image.size, 0);

const EXTENSIONS: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/heic": "heic",
};

/** 기기에서 꺼낸 Blob 은 이름이 없다 — 그대로 붙이면 확장자 없는 "blob" 이 된다 */
function fileName(image: Blob, product: number, order: number) {
    if (image instanceof File && image.name) return image.name;
    return `product-${product}-${order}.${EXTENSIONS[image.type] ?? "jpg"}`;
}

export function buildProductForm(items: readonly ProductUpload[]): FormData {
    const form = new FormData();
    items.forEach((item, i) => {
        form.append(`products[${i}].dto`, JSON.stringify(item.product));
        item.images?.forEach((image, order) => form.append(`products[${i}].files`, image, fileName(image, i, order)));
    });
    return form;
}

/** 한 요청으로 보내기 전에 알 수 있는 제한 초과. 없으면 빈 배열 */
export function findLimitProblems(items: readonly ProductUpload[]): string[] {
    const problems: string[] = [];

    items.forEach((item, i) => {
        if (item.images?.some((image) => image.size > PRODUCT_UPLOAD_LIMITS.fileBytes)) {
            problems.push(`상품 ${i + 1}: 10MB 를 넘는 사진이 있습니다.`);
        }
    });

    const bytes = items.reduce((sum, item) => sum + countBytes(item), 0);
    if (bytes > PRODUCT_UPLOAD_LIMITS.requestBytes) problems.push("요청 전체가 50MB 를 넘습니다.");

    const parts = items.reduce((sum, item) => sum + countParts(item), 0);
    if (parts > PRODUCT_UPLOAD_LIMITS.parts) {
        problems.push(`파트가 ${parts}개입니다. 한 요청에는 ${PRODUCT_UPLOAD_LIMITS.parts}개까지입니다.`);
    }

    return problems;
}
