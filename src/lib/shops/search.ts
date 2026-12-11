import type { SlotInfo } from "./contents";
import type { Series, Title } from "./schema";

/*
 * 가게의 가챠를 이름으로 찾는다(#469). 작품 이름(별명·원어 포함), 시리즈 이름, 종류 이름으로 찾는다 — 예: "치이카와", "먼작귀", "Chiikawa".
 * 화면과 떼어 둔 순수 함수라 테스트로 확인한다(search.test.ts).
 */

/** 이름을 견줄 때 쓰는 모양 — 조합형 한글을 모으고 영문 대소문자와 띄어쓰기를 무시한다 */
const fold = (text: string) => text.normalize("NFC").toLowerCase().replace(/\s+/g, "");

/** 검색어와 얼마나 가까운가. 0 = 작품·시리즈 이름, 1 = 그 안의 종류 이름. 맞지 않으면 null */
export function matchRank(series: Series, title: Title | undefined, query: string): 0 | 1 | null {
    const wanted = fold(query);
    if (!wanted) return null;
    const names = [series.name, ...(series.aliases ?? []), title?.name, ...(title?.aliases ?? [])];
    if (names.some((name) => name !== undefined && fold(name).includes(wanted))) return 0;
    if ((series.lineup ?? []).some((variant) => fold(variant.name).includes(wanted))) return 1;
    return null;
}

export interface FloorSlots {
    floorId: string;
    floorLabel: string;
    slots: readonly SlotInfo[];
}

export interface MachineHit {
    floorId: string;
    floorLabel: string;
    info: SlotInfo;
    /** 이 기기에서 검색어에 맞은 시리즈(겹치면 한 번만) */
    matched: Series[];
}

export interface ShopSearchResult {
    /** 이 가게의 기기 중 맞는 가챠가 든 것. 층 순서, 기기 번호 순서 */
    machines: MachineHit[];
    /** 맞지만 이 가게의 기기에서는 확인되지 않은 시리즈. 가까운 것부터, 새로 나온 것부터 */
    elsewhere: Series[];
}

/** 검색어가 비었으면 null — 화면은 평소 모습을 보인다 */
export function searchShop(
    query: string,
    floors: readonly FloorSlots[],
    series: readonly Series[],
    titles: readonly Title[],
): ShopSearchResult | null {
    if (!fold(query)) return null;
    const titleById = new Map(titles.map((title) => [title.id, title]));
    const ranks = new Map<string, number>();
    for (const each of series) {
        const rank = matchRank(each, each.titleId ? titleById.get(each.titleId) : undefined, query);
        if (rank !== null) ranks.set(each.id, rank);
    }

    const inShop = new Set<string>();
    const machines: MachineHit[] = [];
    for (const floor of floors) {
        for (const info of floor.slots) {
            const matched = new Map<string, Series>();
            for (const tier of info.tiers) {
                if (!tier.series) continue;
                inShop.add(tier.series.id);
                if (ranks.has(tier.series.id)) matched.set(tier.series.id, tier.series);
            }
            if (matched.size > 0) {
                machines.push({
                    floorId: floor.floorId,
                    floorLabel: floor.floorLabel,
                    info,
                    matched: [...matched.values()],
                });
            }
        }
    }

    const elsewhere = series
        .filter((each) => ranks.has(each.id) && !inShop.has(each.id))
        .sort(
            (a, b) =>
                ranks.get(a.id)! - ranks.get(b.id)! ||
                (b.releasedAt ?? "").localeCompare(a.releasedAt ?? "") ||
                a.name.localeCompare(b.name, "ko"),
        );
    return { machines, elsewhere };
}
