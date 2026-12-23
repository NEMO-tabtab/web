import type { Shop } from "./schema";

/*
 * 지도 화면에서 가게를 도시별로 나눠 보는 묶음(#566).
 *
 * 가게 번호의 앞부분으로 나눈다(번호 규칙: scripts/shops/README.md).
 *   kr-(시도코드)-…        한국 — 행정표준코드의 시도. 11 서울, 26 부산, 27 대구
 *   jp-(도도부현코드)-…    일본 — 전국 지방공공단체 코드의 도도부현. 13 도쿄도, 27 오사카부, 40 후쿠오카현
 * 번호 규칙을 따르지 않는 가게(지어낸 예시 매장)는 가운데가 가장 가까운 도시에 넣는다.
 * 어느 쪽으로도 정해지지 않으면 '그 밖' 묶음이다.
 */

export interface ShopArea {
    id: string;
    name: string;
    country: "kr" | "jp";
    /** 번호가 이 글자로 시작하면 이 도시다 */
    idPrefixes: readonly string[];
    /** 번호로 정해지지 않을 때 가까운 도시를 고르는 기준점 */
    center: { lat: number; lng: number };
}

export const SHOP_AREAS: readonly ShopArea[] = [
    { id: "seoul", name: "서울", country: "kr", idPrefixes: ["kr-11-"], center: { lat: 37.5665, lng: 126.978 } },
    { id: "busan", name: "부산", country: "kr", idPrefixes: ["kr-26-"], center: { lat: 35.1796, lng: 129.0756 } },
    { id: "daegu", name: "대구", country: "kr", idPrefixes: ["kr-27-"], center: { lat: 35.8714, lng: 128.6014 } },
    // 창원시의 다섯 구(48121·48123·48125·48127·48129). 경상남도의 다른 시군은 넣지 않는다
    { id: "changwon", name: "창원", country: "kr", idPrefixes: ["kr-48-12"], center: { lat: 35.228, lng: 128.6811 } },
    { id: "tokyo", name: "도쿄", country: "jp", idPrefixes: ["jp-13-"], center: { lat: 35.6812, lng: 139.7671 } },
    { id: "osaka", name: "오사카", country: "jp", idPrefixes: ["jp-27-"], center: { lat: 34.7025, lng: 135.4959 } },
    { id: "fukuoka", name: "후쿠오카", country: "jp", idPrefixes: ["jp-40-"], center: { lat: 33.5902, lng: 130.4207 } },
];

export const OTHER_AREA_ID = "other";
const OTHER_AREA_NAME = "그 밖";

/** 번호 규칙을 따르는 가게 — 이런 가게는 번호로만 도시를 정하고 거리로는 정하지 않는다 */
const RULED_ID = /^(kr|jp)-\d{2}-/;

/** 가까운 도시로 넣어 줄 거리(km). 이보다 멀면 '그 밖' */
const NEAREST_LIMIT_KM = 50;

/** 두 점 사이의 거리(km) — 도시를 고르는 데만 쓰므로 평면 근사로 충분하다 */
function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
    const kmPerDegree = 111.32;
    const dy = (a.lat - b.lat) * kmPerDegree;
    const dx = (a.lng - b.lng) * kmPerDegree * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
    return Math.hypot(dx, dy);
}

/** 가게가 속한 도시의 id. 없으면 OTHER_AREA_ID */
export function shopAreaId(shop: Pick<Shop, "id" | "lat" | "lng">): string {
    const byId = SHOP_AREAS.find((area) => area.idPrefixes.some((prefix) => shop.id.startsWith(prefix)));
    if (byId) return byId.id;
    if (RULED_ID.test(shop.id)) return OTHER_AREA_ID;

    let nearest: { id: string; km: number } | undefined;
    for (const area of SHOP_AREAS) {
        const km = distanceKm(shop, area.center);
        if (km <= NEAREST_LIMIT_KM && (!nearest || km < nearest.km)) nearest = { id: area.id, km };
    }
    return nearest?.id ?? OTHER_AREA_ID;
}

export interface ShopAreaGroup<T> {
    id: string;
    name: string;
    /** '그 밖' 묶음은 나라가 섞일 수 있어 비운다 */
    country?: ShopArea["country"];
    shops: T[];
}

/**
 * 가게를 도시별로 묶는다. 가게가 있는 도시만, SHOP_AREAS 순서로 돌려주고 '그 밖'은 맨 뒤에 둔다.
 * 도시 안의 가게는 받은 순서(목록 파일의 순서) 그대로다.
 */
export function groupShopsByArea<T extends Pick<Shop, "id" | "lat" | "lng">>(shops: readonly T[]): ShopAreaGroup<T>[] {
    const byArea = new Map<string, T[]>();
    for (const shop of shops) {
        const areaId = shopAreaId(shop);
        byArea.set(areaId, [...(byArea.get(areaId) ?? []), shop]);
    }

    const groups: ShopAreaGroup<T>[] = SHOP_AREAS.filter((area) => byArea.has(area.id)).map((area) => ({
        id: area.id,
        name: area.name,
        country: area.country,
        shops: byArea.get(area.id) ?? [],
    }));
    const others = byArea.get(OTHER_AREA_ID);
    if (others) groups.push({ id: OTHER_AREA_ID, name: OTHER_AREA_NAME, shops: others });
    return groups;
}
