/*
 * 등록된 그림이 없는 종류를 채우는 캐릭터 시안(#285). 사진이 없어도 칸이 비어 보이지 않게, 네모의 얼굴이나 캡슐 친구 동글을
 * 종류마다 다르게 놓는다. 어느 것을 쓸지는 종류의 열쇠에서 정해, 같은 종류는 늘 같은 시안이 나온다.
 */
import type { CapsuleExpressionId } from "@/lib/nemo/capsule";
import type { ExpressionId } from "@/lib/nemo/expressions";

export type MockDesign =
    | { kind: "nemo"; expression: ExpressionId }
    | { kind: "capsule"; expression: CapsuleExpressionId };

/** 시안 열두 가지 — 표정이 크게 달라 한눈에 구별되는 것만 골랐다 */
export const MOCK_DESIGNS: readonly MockDesign[] = [
    { kind: "nemo", expression: "base" },
    { kind: "capsule", expression: "base" },
    { kind: "nemo", expression: "happy" },
    { kind: "capsule", expression: "bounce" },
    { kind: "nemo", expression: "curious" },
    { kind: "nemo", expression: "wink" },
    { kind: "capsule", expression: "pop" },
    { kind: "nemo", expression: "calm" },
    { kind: "nemo", expression: "proud" },
    { kind: "capsule", expression: "roll" },
    { kind: "nemo", expression: "sleepy" },
    { kind: "nemo", expression: "surprised" },
];

/** 글자를 정수로 — 같은 글자는 늘 같은 값(FNV-1a) */
export function hashSeed(seed: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < seed.length; i++) {
        hash ^= seed.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

export function mockDesign(seed: string): MockDesign {
    return MOCK_DESIGNS[hashSeed(seed) % MOCK_DESIGNS.length];
}
