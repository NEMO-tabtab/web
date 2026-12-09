import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import NumeralLab from "./NumeralLab";

export const metadata: Metadata = {
    title: "시험: 금액·숫자 글꼴 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 금액·숫자를 손글씨로 그렸을 때의 모습을 지금의 고딕과 견주는 시험 화면(#389).
 * 예시 숫자만 그리는 읽기 전용 화면이라 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소는 읽지 않는다 — 규칙은 docs/experiments.md.
 */
export default function NumeralLabPage() {
    return (
        <DevGate>
            <NumeralLab />
        </DevGate>
    );
}
