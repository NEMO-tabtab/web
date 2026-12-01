import Dexie, { type EntityTable, type Table } from "dexie";

import type { GoodsRegistration } from "@/lib/ai/goodsRecognition";

/*
 * 등록 대기함(#288, 결정 기록 0014) — 넣었지만 아직 기록하지 않은 사진.
 *
 * 기록 DB("nemo")와 **따로 둔다.** 대기 항목은 아직 물건 기록이 아니라서
 *  - 기록 DB 의 버전·백업 형식·합계·계정에 올리기에 끼어들지 않고
 *  - 사용자가 빼거나 기록하면 지운다(삭제 표시만 하는 R2 는 물건 기록의 규칙이다)
 * 대신 백업에도 들어가지 않는다. 카메라로 바로 찍은 사진은 갤러리에 남지 않을 수 있어, 저절로 지우지 않는다.
 */

/** 대기 중인 사진 한 장 = 물건 하나 */
export interface InboxItem {
    /** 기록할 때 물건의 id 로 그대로 쓴다 — 중간에 끊겨 다시 눌러도 두 번 저장되지 않게 */
    id: string;
    /** 저장할 크기로 줄인 사진 */
    photo: Blob;
    /** 칸에 적힌 이름. 비어 있어도 된다 */
    name: string;
    /** 넣은 날(YYYY-MM-DD) — 구매일의 기본값 */
    addedDay: string;
    addedAt: number;
    /** AI 가 알아본 것(#279) */
    fill?: GoodsRegistration;
    /** AI 에게 물어본 결과 한 줄. 있으면 이미 물어본 사진이다 */
    aiNote?: string;
    /** 이름을 AI 나 바코드가 채웠으면 그 글자 — 시리즈를 고르면 종류 이름으로 쓰지 않는다(#292) */
    autoName?: string;
    /** 원본 파일 내용의 SHA-256 — 같은 사진을 알아본다 */
    hash?: string;
    /** 사진에서 읽은 상품 바코드(검증 숫자가 맞는 것) */
    barcode?: string;
    brandName?: string;
    /** 이 물건만의 1개 값. 비어 있으면 함께 넣는 값 */
    price?: string;
    /** 이 물건만의 구매일(YYYY-MM-DD). 비어 있으면 넣은 날 */
    purchaseDate?: string;
    /** false 면 기록할 때 사진을 붙이지 않고, AI 에게 보내거나 오리지도 않는다(구매 화면 캡처 등) */
    keepPhoto?: boolean;
    /** 기기에서 오린 모양(누끼 마스크 PNG, #293) */
    mask?: Blob;
    /** 오려 봤지만 쓸 만하지 않았다 */
    uncut?: boolean;
}

/** 바코드로 찾은 것 중 비어 있는 칸에 넣을 것. 사용자가 적은 이름은 건드리지 않는다 */
export function withBarcodeInfo(item: InboxItem, info: { name?: string; brandName?: string }): Partial<InboxItem> {
    return {
        ...(info.name && !item.name.trim() && { name: info.name, autoName: info.name }),
        ...(info.brandName && !item.brandName && { brandName: info.brandName }),
    };
}

/** 대기 중인 사진 모두에 함께 넣을 값 */
export interface InboxCommon {
    price: string;
    purchasePlace: string;
    seriesName: string;
}

export const EMPTY_COMMON: InboxCommon = { price: "", purchasePlace: "", seriesName: "" };

/** 전에 대기함을 거쳐 기록한 사진 — 파일 내용의 해시로 같은 사진을 알아본다 */
export interface SeenPhoto {
    hash: string;
    productId: string;
}

class InboxDB extends Dexie {
    items!: EntityTable<InboxItem, "id">;
    common!: Table<InboxCommon, string>;
    seen!: EntityTable<SeenPhoto, "hash">;

    constructor() {
        super("nemo-inbox");
        this.version(1).stores({
            items: "id, addedAt",
            common: "",
            seen: "hash",
        });
    }
}

export const inbox = new InboxDB();

const COMMON_KEY = "common";

/** 넣은 순서대로 */
export function listInboxItems(): Promise<InboxItem[]> {
    return inbox.items.orderBy("addedAt").toArray();
}

export function countInboxItems(): Promise<number> {
    return inbox.items.count();
}

export async function addInboxItem(item: InboxItem): Promise<void> {
    await inbox.items.put(item);
}

/** 이미 뺀 항목이면 아무것도 하지 않는다 — 늦게 끝난 처리(AI 답 등)가 뺀 사진을 되살리지 않게 */
export async function updateInboxItem(id: string, patch: Partial<Omit<InboxItem, "id">>): Promise<void> {
    await inbox.items.update(id, patch);
}

/**
 * 저장된 지금 값을 보고 고친다 — 늦게 끝난 처리(AI 답 등)가 그 사이에 적은 것을 덮지 않게.
 * 뺀 항목이면 아무것도 하지 않는다.
 */
export async function modifyInboxItem(id: string, change: (item: InboxItem) => Partial<InboxItem>): Promise<void> {
    await inbox.items
        .where("id")
        .equals(id)
        .modify((item) => {
            Object.assign(item, change(item));
        });
}

/** 늦게 온 바코드 조회 결과를 넣는다 — 그 사이에 적은 이름은 그대로다 */
export function applyBarcodeInfo(id: string, info: { name?: string; brandName?: string }): Promise<void> {
    return modifyInboxItem(id, (item) => withBarcodeInfo(item, info));
}

export async function removeInboxItems(ids: readonly string[]): Promise<void> {
    await inbox.items.bulkDelete([...ids]);
}

export async function readInboxCommon(): Promise<InboxCommon> {
    return (await inbox.common.get(COMMON_KEY)) ?? EMPTY_COMMON;
}

export async function saveInboxCommon(common: InboxCommon): Promise<void> {
    await inbox.common.put(common, COMMON_KEY);
}

export async function rememberSeen(photos: readonly SeenPhoto[]): Promise<void> {
    await inbox.seen.bulkPut([...photos]);
}

export function findSeen(hash: string): Promise<SeenPhoto | undefined> {
    return inbox.seen.get(hash);
}
