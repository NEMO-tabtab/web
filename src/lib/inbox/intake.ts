/*
 * 고른 사진을 등록 대기함에 담는다(#291).
 *
 * 화면 밖에 두는 까닭: 담는 중에 화면을 옮겨도 끝까지 담기게 하려는 것이다.
 * 한 장씩 처리한다 — 휴대폰 사진 수십 장을 한꺼번에 풀면 메모리가 모자란다.
 */

import { lookupBarcode, type BarcodeInfo } from "@/lib/api/barcode";
import { API_CONFIGURED } from "@/lib/api/client";
import { addInboxItem, applyBarcodeInfo, type InboxItem } from "@/lib/db/inbox";
import { newId } from "@/lib/db/products";
import { compressImage } from "@/lib/image";
import { localDay } from "@/lib/quickAdd";

import { hashPhoto, readBarcodeFromPhoto } from "./readPhoto";

export type IntakeEvent =
    /** 한 장이 담겼다. `stored` 가 false 면 기기에 남기지 못해, 화면을 벗어나면 사라진다 */
    | { kind: "added"; item: InboxItem; stored: boolean }
    /** 담는 중인 수가 바뀌었다 */
    | { kind: "progress" }
    /** 사진의 바코드로 상품 정보를 찾았다 */
    | { kind: "found"; id: string; info: BarcodeInfo };

/** 테스트에서 바꿔 끼우는 것 — 줄이기는 브라우저(캔버스)에서만 돈다 */
export interface IntakeDeps {
    compress?: (photo: Blob) => Promise<Blob>;
    now?: () => number;
    hash?: (photo: Blob) => Promise<string>;
    readBarcode?: (photo: Blob) => Promise<string | null>;
    lookup?: (barcode: string) => Promise<BarcodeInfo | null>;
}

/** 서버 주소가 없으면(로컬 전용 빌드) 찾지 않는다 */
const defaultLookup = async (barcode: string) => (API_CONFIGURED ? lookupBarcode(barcode) : null);

const listeners = new Set<(event: IntakeEvent) => void>();
const emit = (event: IntakeEvent) => listeners.forEach((listener) => listener(event));

let pending = 0;
let chain: Promise<void> = Promise.resolve();

/** 아직 담는 중인 사진 수 */
export const readPendingIntake = () => pending;

export function subscribeIntake(listener: (event: IntakeEvent) => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** 해시와 바코드는 도우미다 — 못 구해도 사진은 담는다 */
const optional = async <T>(run: () => Promise<T>): Promise<T | undefined> => run().catch(() => undefined);

/** 번호만 서버에 보낸다. 사진은 보내지 않는다. 못 찾거나 오프라인이면 그대로 둔다 */
async function fillFromBarcode(id: string, barcode: string, lookup: NonNullable<IntakeDeps["lookup"]>) {
    const info = await optional(() => lookup(barcode));
    if (!info) return;
    await optional(() => applyBarcodeInfo(id, info));
    emit({ kind: "found", id, info });
}

async function takeOne(file: Blob, addedAt: number, deps: Required<Omit<IntakeDeps, "now">>) {
    try {
        // 해시와 바코드는 줄이기 전의 원본에서 — 줄이면 바코드 줄이 뭉개진다
        const hash = await optional(() => deps.hash(file));
        const barcode = await optional(() => deps.readBarcode(file));
        const photo = await deps.compress(file);
        const item: InboxItem = {
            id: newId(),
            photo,
            name: "",
            addedAt,
            addedDay: localDay(new Date(addedAt)),
            ...(hash && { hash }),
            ...(barcode && { barcode }),
        };
        let stored = true;
        try {
            await addInboxItem(item);
        } catch {
            // 저장 공간이 없는 등 — 화면에는 보여 주고, 남지 않는다고 알린다
            stored = false;
        }
        emit({ kind: "added", item, stored });
        return barcode ? { id: item.id, barcode } : undefined;
    } finally {
        pending -= 1;
        emit({ kind: "progress" });
    }
}

/**
 * 고른 순서대로 담는다. 앞서 담던 것이 있으면 그 뒤에.
 * 돌려주는 약속은 바코드 조회까지 끝났을 때 풀린다 — 화면은 기다리지 않는다.
 */
export function intakePhotos(files: readonly Blob[], deps: IntakeDeps = {}): Promise<void> {
    const {
        compress = compressImage,
        now = Date.now,
        hash = hashPhoto,
        readBarcode = readBarcodeFromPhoto,
        lookup = defaultLookup,
    } = deps;
    const start = now();
    pending += files.length;
    emit({ kind: "progress" });

    const lookups: Promise<void>[] = [];
    files.forEach((file, order) => {
        // 한 장이 실패해도 다음 장은 담는다
        chain = chain
            .then(async () => {
                const found = await takeOne(file, start + order, { compress, hash, readBarcode, lookup });
                // 조회는 줄을 세우지 않는다 — 잠든 서버를 기다리느라 다음 사진이 늦지 않게
                if (found) lookups.push(fillFromBarcode(found.id, found.barcode, lookup));
            })
            .catch(() => {});
    });
    return chain.then(() => Promise.all(lookups)).then(() => undefined);
}
