/*
 * 기기의 상품 기록을 계정에 올린다(#281, 결정 기록 0012).
 *
 * - 아직 올리지 않은 기록만, 묶어서 보낸다(R6). 올린 뒤의 수정·삭제는 보내지 않는다
 * - 서버는 묶음을 전부 등록하거나 전부 취소한다. 성공한 묶음만 "올림"으로 표시한다
 * - 응답을 못 받으면 등록됐는지 알 수 없다 — 더 보내지 않고 멈춘다
 * - 서버가 로그인을 받아 주지 않으면(401) 한 번 갱신해 보고 같은 묶음을 다시 보낸다(#376). 갱신하지 못하면 멈춘다
 * - 기기의 기록은 지우거나 고치지 않는다(올린 계정 표시만 한다)
 */

import { ApiError, apiFetch } from "@/lib/api/client";
import {
    buildProductForm,
    countBytes,
    countParts,
    PRODUCT_UPLOAD_LIMITS,
    type ProductUpload,
} from "@/lib/api/productForm";
import type { Product } from "@/lib/db";
import { listImages, listPendingUploads, markUploaded } from "@/lib/db/products";

/** 한 묶음의 상품 수. 전체 취소 방식이라 작게 둔다 */
const MAX_PRODUCTS_PER_REQUEST = 10;
/** 요청 제한 50MB 에서 multipart 머리글 몫을 남긴다 */
const MAX_BYTES_PER_REQUEST = PRODUCT_UPLOAD_LIMITS.requestBytes - 5 * 1024 * 1024;
/** 잠든 서버가 깨는 데 114초가 걸린 적이 있다 */
const WAKE_TIMEOUT_MS = 150_000;
const UPLOAD_TIMEOUT_MS = 180_000;
/** 하나씩 다시 보낼 때 이만큼 잇달아 실패하면 기록 문제가 아니라고 보고 멈춘다 */
const MAX_FAILURES_IN_A_ROW = 3;

/**
 * 기기의 기록 → 등록 API 의 상품 정보.
 * 지금 서버(dev)가 쓰는 칸만 보낸다. 가격·개수·상태·브랜드·구매일 등은 기기에만 남는다.
 */
export function toProductDto(product: Product, userIdx: number) {
    return {
        userIdx,
        productNm: product.name,
        content: product.memo,
        barcode: product.barcode,
        place: product.place,
    };
}

export interface PendingUpload {
    id: string;
    upload: ProductUpload;
}

/** 상품 수·파트 수·크기 제한 안에서 앞에서부터 나눈다 */
export function planBatches(items: readonly PendingUpload[]): PendingUpload[][] {
    const batches: PendingUpload[][] = [];
    let batch: PendingUpload[] = [];
    let parts = 0;
    let bytes = 0;

    for (const item of items) {
        const itemParts = countParts(item.upload);
        const itemBytes = countBytes(item.upload);
        const full =
            batch.length >= MAX_PRODUCTS_PER_REQUEST ||
            parts + itemParts > PRODUCT_UPLOAD_LIMITS.parts ||
            bytes + itemBytes > MAX_BYTES_PER_REQUEST;
        if (full && batch.length > 0) {
            batches.push(batch);
            batch = [];
            parts = 0;
            bytes = 0;
        }
        batch.push(item);
        parts += itemParts;
        bytes += itemBytes;
    }
    if (batch.length > 0) batches.push(batch);

    return batches;
}

type SendResult = "ok" | "rejected" | "auth" | "stop";

/** 서버가 답을 하고 등록하지 않았다고 알린 것인지 */
function isRejected(error: unknown) {
    if (!(error instanceof ApiError)) return false;
    if (error.kind === "envelope") return true;
    return error.kind === "http" && [400, 413, 500].includes(error.status ?? 0);
}

async function send(batch: readonly PendingUpload[], token: string): Promise<SendResult> {
    try {
        await apiFetch({
            method: "POST",
            path: "/api/product",
            form: buildProductForm(batch.map((item) => item.upload)),
            token,
            timeoutMs: UPLOAD_TIMEOUT_MS,
        });
        return "ok";
    } catch (error) {
        // 토큰이 만료됐거나 서버가 받아 주지 않는다 — 등록되지 않았으니 새 토큰으로 다시 보내 볼 수 있다
        if (error instanceof ApiError && error.kind === "http" && error.status === 401) return "auth";
        return isRejected(error) ? "rejected" : "stop";
    }
}

export interface UploadOptions {
    userIdx: number;
    token: string;
    /** 올리는 사이에 로그아웃하거나 계정을 바꾸면 false — 더 보내지 않는다 */
    isSameAccount?: () => boolean;
    /** 서버가 로그인을 받아 주지 않을 때 새 접근 토큰을 받아 온다. 받지 못하면 null — 그때는 멈춘다 */
    renewToken?: () => Promise<string | null>;
    onProgress?: (uploaded: number, total: number) => void;
}

export interface UploadResult {
    /** 올리려던 기록 수 */
    total: number;
    uploaded: number;
}

export async function uploadPendingProducts({
    userIdx,
    token,
    isSameAccount = () => true,
    renewToken,
    onProgress,
}: UploadOptions): Promise<UploadResult> {
    const pending = await listPendingUploads();
    const total = pending.length;
    let uploaded = 0;
    const result = () => ({ total, uploaded });
    if (total === 0) return result();
    onProgress?.(0, total);

    // 잠든 서버에 큰 요청부터 보내면 시간 초과가 나고, 등록됐는지 알 수 없게 된다
    try {
        await apiFetch({ method: "GET", path: "/api/health", timeoutMs: WAKE_TIMEOUT_MS });
    } catch {
        return result();
    }

    const items: PendingUpload[] = [];
    for (const product of pending) {
        const images = (await listImages(product.id)).map((image) => image.blob);
        // 압축에 실패해 원본이 남은 사진은 제한을 넘을 수 있다. 사진을 빼고 올리지 않고 그 기록을 남겨 둔다
        if (images.some((image) => image.size > PRODUCT_UPLOAD_LIMITS.fileBytes)) continue;
        items.push({ id: product.id, upload: { product: toProductDto(product, userIdx), images } });
    }

    const succeed = async (batch: readonly PendingUpload[]) => {
        await markUploaded(
            batch.map((item) => item.id),
            userIdx,
        );
        uploaded += batch.length;
        onProgress?.(uploaded, total);
    };

    // 갱신해서 받은 토큰은 이어지는 묶음에도 쓴다
    let activeToken = token;
    const sendWithRenewal = async (batch: readonly PendingUpload[]): Promise<SendResult> => {
        const sent = await send(batch, activeToken);
        if (sent !== "auth") return sent;

        const fresh = await renewToken?.();
        if (!fresh || !isSameAccount()) return "stop";
        activeToken = fresh;
        const again = await send(batch, activeToken);
        // 새 토큰도 받아 주지 않으면 더 보내도 소용없다
        return again === "auth" ? "stop" : again;
    };

    let failuresInARow = 0;
    for (const batch of planBatches(items)) {
        if (!isSameAccount()) return result();

        const sent = await sendWithRenewal(batch);
        if (sent === "stop") return result();
        if (sent === "ok") {
            await succeed(batch);
            failuresInARow = 0;
            continue;
        }

        // 거절된 묶음은 하나씩 다시 보낸다 — 한 건의 문제로 나머지가 올라가지 못하지 않게
        for (const item of batch) {
            if (!isSameAccount()) return result();
            const alone = batch.length === 1 ? sent : await sendWithRenewal([item]);
            if (alone === "stop") return result();
            if (alone === "ok") {
                await succeed([item]);
                failuresInARow = 0;
            } else if (++failuresInARow >= MAX_FAILURES_IN_A_ROW) {
                return result();
            }
        }
    }

    return result();
}
