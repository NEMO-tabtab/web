import type { KeyringDetail } from "./keyring";
import type { TraceOptions } from "./trace";

/*
 * 화질 표(#337). three 를 가져오지 않아서 화면 틀(PileLab)이 이 표만 읽어도 3D 그림 코드가 함께 내려오지 않는다.
 */

/**
 * 화질 두 가지. '가볍게'는 갤럭시 S10(2019년) 정도를 가장 낮은 기준으로 삼는다.
 * - 가볍게: 가벼운 쌓기 계산, 빛 계산이 가벼운 재질, 줄인 모양, 낮은 해상도에서 시작해 느리면 더 낮춘다.
 * - 예쁘게: 물리 계산, 환경 빛이 비치는 재질, 높은 해상도.
 */
export type Quality = "light" | "rich";

export interface Tier {
    label: string;
    antialias: boolean;
    maxPixelRatio: number;
    /** 느린 기기에서 해상도를 낮출 수 있는 가장 낮은 값 */
    minPixelRatio: number;
    environment: boolean;
    physics: boolean;
    trace: TraceOptions;
    detail: KeyringDetail;
}

export const TIERS: Record<Quality, Tier> = {
    light: {
        label: "가볍게",
        antialias: false,
        maxPixelRatio: 1.5,
        minPixelRatio: 0.75,
        environment: false,
        physics: false,
        trace: { epsilon: 3.4, rounds: 1 },
        detail: { bevel: false, ring: [10, 4] },
    },
    rich: {
        label: "예쁘게",
        antialias: true,
        maxPixelRatio: 2,
        minPixelRatio: 1,
        environment: true,
        physics: true,
        trace: { epsilon: 2.2, rounds: 1 },
        detail: { bevel: true, ring: [24, 8] },
    },
};
