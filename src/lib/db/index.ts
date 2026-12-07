import Dexie, { type EntityTable } from "dexie";

/** 제품 상태 — 나쁨 → 미개봉 순서 자체가 등급이다 */
export type ProductStatus = "BAD" | "POOR" | "GOOD" | "EXCELLENT" | "NEW";

/**
 * 물건을 뽑은 곳 — 굿즈샵의 어느 가챠 기기, 몇째 단인지.
 * 굿즈샵 데이터(public/shops)는 나중에 바뀌거나 빠질 수 있어서, 고른 순간의 이름과 번호를 함께 적어 둔다.
 * 그래야 굿즈샵 데이터가 달라져도 "어디서 뽑았는지"는 그대로 읽힌다.
 */
export interface ProductOrigin {
    shopId: string;
    shopName: string;
    /** 고를 때 본 매장 구조의 버전 */
    layoutVersion: number;
    floorId: string;
    /** "1층" */
    floorLabel: string;
    slotId: string;
    /** 층 안에서 매긴 기기 번호(내부 지도에 적힌 번호) */
    machineNumber: number;
    /** 아래부터 0 */
    tier: number;
    /** 고를 때 그 단에 들어 있던 시리즈. 비어 있었거나 몰랐으면 null */
    seriesId: string | null;
    seriesName: string | null;
}

/**
 * 물건이 어느 시리즈의 어떤 종류인지(#167, #201).
 * 카탈로그(public/shops)에서 골랐으면 id 가 있고, 사용자가 직접 적은 시리즈("내 시리즈")면 id 가 null 이다 —
 * 그때는 이름으로 묶는다. 카탈로그가 바뀌거나 빠져도 읽히도록 고른 순간의 이름을 함께 적는다(origin 과 같은 방식).
 */
export interface ProductCatalog {
    /** 카탈로그의 시리즈 id. 사용자가 적은 시리즈면 null */
    seriesId: string | null;
    seriesName: string;
    /** 카탈로그의 종류 id. 사용자가 적었거나 종류를 모르면 null */
    variantId: string | null;
    /** 종류 이름. 아직 모르면(안 뜯었거나 안 적었으면) null */
    variantName: string | null;
}

/** 내놓는 방법 — 팔아요 / 바꿔요 */
export type ListingKind = "sell" | "swap";

/**
 * 이 물건을 내놓는지(#361, 결정 기록 0015). 내놓지 않은 물건은 null 이다.
 * 거래를 하는 것이 아니라 "내놓았다"는 표시다 — 서버로 올리지 않고 판매 카드 그림에만 쓴다(0단계).
 * 수량이 여럿이면 그 기록의 수량 전체를 내놓는 것으로 본다.
 */
export interface ProductListing {
    kind: ListingKind;
    /** 희망 가격(원). 팔아요이고 적었을 때만 있고, 가격을 적지 않았거나 바꿔요이면 null */
    askingPrice: number | null;
    /** 짧은 메모. 비면 빈 문자열 */
    note: string;
}

/**
 * 기기에 저장되는 물건 한 건.
 *
 * 로그인 전에는 이 기기가 유일한 원본이다. 나중에 서버와 동기화할 수 있도록
 * id 는 기기에서 만든 UUID 를 쓰고(서버 번호에 기대지 않는다), 삭제는 deletedAt 만 찍는다.
 * 서버 DTO 와의 필드 이름 변환은 동기화 계층 한 곳에서 맡는다.
 */
export interface Product {
    id: string;
    name: string;
    /** 1개당 구매 가격(원). 선물이면 0 */
    price: number;
    count: number;
    isGift: boolean;
    category: string;
    status: ProductStatus;
    /** 보관 장소 */
    place: string;
    modelName: string;
    brandName: string;
    barcode: string;
    /** YYYY-MM-DD. 모르면 빈 문자열 */
    purchaseDate: string;
    purchasePlace: string;
    memo: string;
    createdAt: number;
    updatedAt: number;
    deletedAt: number | null;
    /** 서버에 올라간 뒤의 productIdx. 로그인 전에는 null */
    serverId: number | null;
    /** 이 기록을 올린 계정의 userIdx. 아직 올리지 않았으면 null (결정 기록 0012) */
    ownerId: number | null;
    /**
     * 뽑은 곳. 고르지 않았으면 null, 이 필드가 생기기 전(2026-11)에 만든 기록에는 아예 없다.
     * 색인이 아니라서 Dexie 버전을 올리지 않았다 — 읽을 때 없는 것과 null 을 같게 다룬다.
     */
    origin?: ProductOrigin | null;
    /**
     * 시리즈·종류. 고르지 않았으면 null, 이 필드가 생기기 전에 만든 기록에는 아예 없다.
     * origin 처럼 색인이 아니라서 Dexie 버전을 올리지 않았다 — 읽을 때 없는 것과 null 을 같게 다룬다.
     */
    catalog?: ProductCatalog | null;
    /**
     * 내놓기. 내놓지 않았으면 null, 이 필드가 생기기 전(2026-12)에 만든 기록에는 아예 없다.
     * origin·catalog 처럼 색인이 아니라서 Dexie 버전을 올리지 않았다 — 읽을 때 없는 것과 null 을 같게 다룬다.
     */
    listing?: ProductListing | null;
}

/**
 * 사진에서 물건만 오려 낸 모양(누끼, 결정 기록 0010).
 * 오린 그림이 아니라 모양만 둔다 — 사진과 이 마스크로 그때 그린다. 사진을 지우면 함께 없어진다.
 */
export interface ImageCutout {
    /** 흰색의 투명도가 곧 물건인 PNG. 사진과 같은 비율이다(크기는 다를 수 있다) */
    mask: Blob;
    /** auto = 자동 모델이 오림, hand = 사용자가 손으로 따라 그림 */
    method: "auto" | "hand";
    createdAt: number;
}

/** 제품 사진. 원본 대신 줄인 JPEG Blob 을 저장한다 (src/lib/image.ts) */
export interface ProductImage {
    id: string;
    productId: string;
    blob: Blob;
    /** 0부터. 0번이 대표 사진 */
    order: number;
    createdAt: number;
    /**
     * 오린 모양. 오리지 않았으면 없거나 null.
     * 색인이 아니라서 Dexie 버전을 올리지 않았다(origin·catalog 와 같은 방식) — 읽을 때 없는 것과 null 을 같게 다룬다.
     */
    cutout?: ImageCutout | null;
}

class NemoDB extends Dexie {
    products!: EntityTable<Product, "id">;
    images!: EntityTable<ProductImage, "id">;

    constructor() {
        super("nemo");
        this.version(1).stores({
            products: "id, createdAt, barcode",
            images: "id, productId, [productId+order]",
        });
    }
}

/** 열기는 첫 쿼리 때 일어난다 — 서버 렌더링 중에 import 돼도 IndexedDB 를 건드리지 않는다 */
export const db = new NemoDB();
