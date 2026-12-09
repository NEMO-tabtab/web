import { coverage, type Mask } from "./mask";

/*
 * 누끼를 고르는 화면(#386)의 규칙 — 어떤 방법이 있고, 어떤 방법으로 얻은 모양을 어떻게 저장하며,
 * 언제 한 번 더 묻는가. 화면(src/components/cutout/)과 떼어 둔 순수 함수라 테스트로 확인한다.
 */

/** 누끼를 얻는 방법. auto = 모델이 알아서, tap = 물건을 눌러서(MobileSAM), draw = 둘레를 손가락으로 그려서 */
export type CutoutMode = "auto" | "tap" | "draw";

export const CUTOUT_MODES: readonly { value: CutoutMode; label: string; hint: string }[] = [
    { value: "auto", label: "자동", hint: "물건을 자동으로 찾아서 오려요." },
    {
        value: "tap",
        label: "눌러서",
        hint: "오리고 싶은 물건을 눌러 주세요. 모자라면 더 누르고, 넘치면 '빼기'를 고른 뒤 넘친 곳을 눌러요.",
    },
    {
        value: "draw",
        label: "그려서",
        hint: "물건 둘레를 손가락으로 한 바퀴 그려 주세요. 먹색으로 덮인 곳이 오려져요.",
    },
];

/** 사진 기록에 남기는 방법. 사용자가 직접 고른 것(눌러서·그려서)은 hand 다 — 자동 오리기가 덮어쓰지 않는다 */
export type StoredMethod = "auto" | "hand";

export function methodOf(mode: CutoutMode): StoredMethod {
    return mode === "auto" ? "auto" : "hand";
}

/** 창을 처음 열 때 보여 줄 방법. 고치러 온 사람(이미 오린 모양이 있음)은 전처럼 그려서, 처음 오리는 사람은 자동으로 */
export function initialMode(hasStored: boolean): CutoutMode {
    return hasStored ? "draw" : "auto";
}

/**
 * 이 모양을 저장하면 사용자가 손으로 고친 모양이 자동 결과로 바뀌는가 — 그러면 저장하기 전에 한 번 묻는다.
 * 자동 오리기는 원래 손으로 고친 것을 덮어쓰지 않는다(covers.ts). 사용자가 '자동'을 골라 저장하는 것만 예외다.
 */
export function replacesHandMade(stored: { method: StoredMethod } | null | undefined, mode: CutoutMode): boolean {
    return stored?.method === "hand" && mode === "auto";
}

/** 방법마다 아직 저장하지 않은 모양. 방법을 오가도 각자 그린 것은 남는다 */
export type Candidates = Partial<Record<CutoutMode, Mask | null>>;

/** 저장할 모양이 있는가 — 물건이 하나도 없는 빈 모양은 저장하지 않는다 */
export function hasShape(mask: Mask | null | undefined): mask is Mask {
    return mask != null && coverage(mask) > 0;
}
