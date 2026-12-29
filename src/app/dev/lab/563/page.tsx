import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import WaitBoxLab from "./WaitBoxLab";

export const metadata: Metadata = {
    title: "시험: 받는 동안 네모 상자 치기 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 오리는 파일을 받는 동안 닫힌 네모 상자를 치면 크레딧을 조금 받는 시험 화면(#563).
 * 받는 것도 크레딧도 흉내라 아무것도 받거나 서버로 보내지 않는다. 설정과 모의 잔액은 이 화면의 저장 칸에만 둔다.
 * 읽기 전용으로 보고 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소도 건드리지 않는다 — 규칙은 docs/experiments.md.
 */
export default function WaitBoxLabPage() {
    return (
        <DevGate>
            <WaitBoxLab />
        </DevGate>
    );
}
