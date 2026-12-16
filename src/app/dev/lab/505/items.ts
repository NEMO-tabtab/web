import type { PoolEntry } from "@/lib/handleTurn/pull";

/*
 * '네모 도감'(가챠와 상관없는 우리만의 도감, 이 기기에만 남는다)의 시험용 내용(#505).
 * 한국의 시·도 이름으로 만든 키링이다 — 크레딧으로 뽑으면 이 중 하나가 같은 확률로 나오고, 이미 가진 것이 또 나올 수 있다
 * (결정 기록 0006·0018, 2026-12-16 사용자가 정함: 우선 지역 이름을 모으는 것으로 시험하고, 시·도마다 한 칸씩 둔다).
 * 시험 화면과 함께 지운다.
 *
 * 시·도 목록은 2026-07-01에 광주광역시와 전라남도가 '전남광주통합특별시'로 합쳐진 것을 반영해 열여섯 곳이다(보도 기준).
 * 대전·충남, 대구·경북의 통합은 아직 이루어지지 않은 것으로 보이지만 확인하지 못했다. 행정구역이 바뀌면 이 표만 고친다.
 */

/** 키링 판의 모양 — 특별시·광역시는 둥근 네모, 특별자치시는 원, 도는 방패 */
export type KeyringPlate = "city" | "circle" | "shield";

export interface LabItem extends PoolEntry {
    /** 공식 이름 */
    region: string;
    /** 키링 그림에 새기는 짧은 이름 */
    short: string;
    plate: KeyringPlate;
}

const item = (id: string, region: string, short: string, plate: KeyringPlate): LabItem => ({
    id,
    region,
    short,
    plate,
    weight: 1,
});

/** 모두 같은 가중치다 — 열여섯 가지면 각각 6.25%이고 딱 떨어진다. 희귀한 것은 두지 않는다 */
export const ITEMS: readonly LabItem[] = [
    item("seoul", "서울특별시", "서울", "city"),
    item("busan", "부산광역시", "부산", "city"),
    item("daegu", "대구광역시", "대구", "city"),
    item("incheon", "인천광역시", "인천", "city"),
    item("jeonnam-gwangju", "전남광주통합특별시", "전남광주", "city"),
    item("daejeon", "대전광역시", "대전", "city"),
    item("ulsan", "울산광역시", "울산", "city"),
    item("sejong", "세종특별자치시", "세종", "circle"),
    item("gyeonggi", "경기도", "경기", "shield"),
    item("gangwon", "강원특별자치도", "강원", "shield"),
    item("chungbuk", "충청북도", "충북", "shield"),
    item("chungnam", "충청남도", "충남", "shield"),
    item("jeonbuk", "전북특별자치도", "전북", "shield"),
    item("gyeongbuk", "경상북도", "경북", "shield"),
    item("gyeongnam", "경상남도", "경남", "shield"),
    item("jeju", "제주특별자치도", "제주", "shield"),
];

export const ITEM_IDS = ITEMS.map((each) => each.id);

export function itemOf(id: string): LabItem | undefined {
    return ITEMS.find((each) => each.id === id);
}

/** 키링 카드의 이름 */
export function itemTitle(each: LabItem): string {
    return `${each.region} 키링`;
}
