import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import HandleTurnLab from "./HandleTurnLab";

export const metadata: Metadata = {
    title: "시험: 가챠에 들러 도감 채우기 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 가챠에 들러 손잡이를 손으로 돌려 '네모 도감'을 채우는 시험 화면(#505). 크레딧도 도감 카드도 이 기기의 시험용 값일 뿐
 * 아무것도 서버로 보내지 않으므로 읽기 전용으로 보고 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소도 건드리지 않는다
 * — 규칙은 docs/experiments.md.
 */
export default function HandleTurnLabPage() {
    return (
        <DevGate>
            <HandleTurnLab />
        </DevGate>
    );
}
