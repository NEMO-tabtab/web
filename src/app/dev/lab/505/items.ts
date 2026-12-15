import type { PoolEntry } from "@/lib/handleTurn/pull";
import type { CapsuleExpressionId } from "@/lib/nemo/capsule";
import type { ExpressionId } from "@/lib/nemo/expressions";
import type { PoseId } from "@/lib/nemo/poses";

/*
 * 크레딧으로 뽑았을 때 캡슐에서 나오는 것의 시험용 예시(#505).
 * 실제 보상(캐릭터·꾸미기 같은 것)은 정해지지 않았다. 이 시험은 "동전을 넣고 돌려서 무언가 나오는 흐름"을 느껴 보려는 것이라,
 * 이미 앱에 있는 네모와 동글의 그림(자세·표정)으로 여덟 가지를 만들어 썼다. 시험 화면과 함께 지운다.
 */

export type ItemArt =
    | { kind: "nemo"; pose: PoseId; expression: ExpressionId }
    | { kind: "friend"; expression: CapsuleExpressionId };

export interface LabItem extends PoolEntry {
    title: string;
    art: ItemArt;
}

const nemo = (pose: PoseId, expression: ExpressionId): ItemArt => ({ kind: "nemo", pose, expression });

/** 가중치는 천 분의 몇(‰)이다 — 합이 1000이면 확률(%)이 소수 첫째 자리까지 딱 떨어진다 */
export const ITEMS: readonly LabItem[] = [
    { id: "wave", title: "인사하는 네모", rarity: "common", weight: 175, art: nemo("wave", "happy") },
    { id: "store", title: "담는 네모", rarity: "common", weight: 175, art: nemo("store", "calm") },
    { id: "search", title: "찾는 네모", rarity: "common", weight: 175, art: nemo("search", "curious") },
    { id: "snap", title: "찰칵 네모", rarity: "common", weight: 175, art: nemo("snap", "wink") },
    { id: "cheer", title: "만세 네모", rarity: "rare", weight: 80, art: nemo("cheer", "excited") },
    { id: "pack", title: "꾸러미 네모", rarity: "rare", weight: 80, art: nemo("pack", "proud") },
    { id: "sleep", title: "졸린 네모", rarity: "rare", weight: 80, art: nemo("sleep", "sleepy") },
    { id: "friend", title: "구르는 동글", rarity: "epic", weight: 60, art: { kind: "friend", expression: "bounce" } },
];

export const ITEM_IDS = ITEMS.map((item) => item.id);

export function itemOf(id: string): LabItem | undefined {
    return ITEMS.find((item) => item.id === id);
}
