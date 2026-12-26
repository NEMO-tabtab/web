import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import CreditPlaceLab from "./CreditPlaceLab";

export const metadata: Metadata = {
    title: "시험: 크레딧을 보일 자리 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 크레딧을 보일 세 자리(마이 프로필 카드, 받는 순간, 네모 도감 뽑기 화면 맨 위)를 견주어 보는 시험 화면(#572).
 * 모의 숫자만 쓰고 저장하지도 밖으로 보내지도 않는다. 읽기 전용으로 보고 숨은 입구(DevGate)로 연다 — 규칙은 docs/experiments.md.
 */
export default function CreditPlaceLabPage() {
    return (
        <DevGate>
            <CreditPlaceLab />
        </DevGate>
    );
}
