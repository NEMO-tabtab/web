/*
 * 연습에 쓰는 견본 사진(#562). 실제 사진이 아니라 시험 화면이 그리는 그림이고, 어디에도 저장하지 않는다.
 * 캐릭터는 그리지 않는다(디자인 규칙 U8) — 물건 모양만 그린다.
 */

export type SampleKind = "keyring" | "capsule" | "stand" | "badge" | "postcard" | "keyrings3";

export interface Sample {
    id: SampleKind;
    /** 화면 읽기용 이름 */
    label: string;
    /** 이 사진에서 찾았다고 보는 물건 수. 2 이상이면 '골라서 나누기'가 보인다 */
    goods: number;
}

export const SAMPLES: readonly Sample[] = [
    { id: "keyrings3", label: "키링 세 개가 나란히 놓인 견본 사진", goods: 3 },
    { id: "keyring", label: "키링 하나 견본 사진", goods: 1 },
    { id: "capsule", label: "가챠 캡슐 견본 사진", goods: 1 },
    { id: "stand", label: "아크릴 스탠드 견본 사진", goods: 1 },
    { id: "badge", label: "캔배지 견본 사진", goods: 1 },
    { id: "postcard", label: "엽서 견본 사진", goods: 1 },
];

export function findSample(id: SampleKind): Sample {
    return SAMPLES.find((sample) => sample.id === id) ?? SAMPLES[1];
}

/** 등록 화면의 사진 한 줄(견본). 나눠 담은 것은 `part`(1부터)가 있다 */
export interface Draft {
    key: string;
    sample: SampleKind;
    name: string;
    part?: number;
}

/** 이 줄에서 '골라서 나누기'를 보이는가 — 나누기 전의 여럿 찍힌 사진만 */
export function canSplit(draft: Draft): boolean {
    return draft.part === undefined && findSample(draft.sample).goods >= 2;
}

/** 한 줄을 고른 물건마다의 줄로 바꾼다. 고른 것이 하나도 없으면 그대로 둔다 */
export function splitDraft(drafts: readonly Draft[], key: string, parts: readonly number[]): Draft[] {
    const index = drafts.findIndex((draft) => draft.key === key);
    if (index < 0 || parts.length === 0) return [...drafts];
    const source = drafts[index];
    const pieces = [...parts]
        .sort((a, b) => a - b)
        .map((part) => ({ key: `${source.key}-${part}`, sample: source.sample, name: "", part }));
    return [...drafts.slice(0, index), ...pieces, ...drafts.slice(index + 1)];
}
