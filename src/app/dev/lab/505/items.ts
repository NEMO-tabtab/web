import type { PoolEntry } from "@/lib/handleTurn/pull";
import type { CapsuleExpressionId } from "@/lib/nemo/capsule";
import type { ExpressionId } from "@/lib/nemo/expressions";
import type { PoseId } from "@/lib/nemo/poses";

/*
 * '네모 도감'(가챠와 상관없는 우리만의 도감, 이 기기에만 남는다)의 시험용 예시(#505).
 * 크레딧으로 뽑으면 이 중 하나가 같은 확률로 나오고, 이미 가진 것이 또 나올 수 있다(결정 기록 0006·0018).
 * 실제 도감의 종류·그림·이름은 정해지지 않았다. 이 시험은 "동전을 넣고 돌려서 도감이 채워지는 흐름"을 느껴 보려는 것이라,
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

/** 모두 같은 가중치다 — 여덟 가지면 각각 12.5%이고 딱 떨어진다. 희귀한 것은 두지 않는다 */
export const ITEMS: readonly LabItem[] = [
    { id: "wave", title: "인사하는 네모", weight: 1, art: nemo("wave", "happy") },
    { id: "store", title: "담는 네모", weight: 1, art: nemo("store", "calm") },
    { id: "search", title: "찾는 네모", weight: 1, art: nemo("search", "curious") },
    { id: "snap", title: "찰칵 네모", weight: 1, art: nemo("snap", "wink") },
    { id: "cheer", title: "만세 네모", weight: 1, art: nemo("cheer", "excited") },
    { id: "pack", title: "꾸러미 네모", weight: 1, art: nemo("pack", "proud") },
    { id: "sleep", title: "졸린 네모", weight: 1, art: nemo("sleep", "sleepy") },
    { id: "friend", title: "구르는 동글", weight: 1, art: { kind: "friend", expression: "bounce" } },
];

export const ITEM_IDS = ITEMS.map((item) => item.id);

export function itemOf(id: string): LabItem | undefined {
    return ITEMS.find((item) => item.id === id);
}
