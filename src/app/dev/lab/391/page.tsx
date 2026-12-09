import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import RoundLab from "./RoundLab";

export const metadata: Metadata = {
    title: "시험: 둥근 모서리와 손글씨형 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 둥근 모서리를 정리한 안과 손으로 그린 듯 흔들리는 선의 안을 지금과 같은 샘플 화면에서 견주는 시험 화면(#391).
 * 예시만 그리는 읽기 전용 화면이라 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소는 읽지 않는다 — 규칙은 docs/experiments.md.
 */
export default function RoundLabPage() {
    return (
        <DevGate>
            <RoundLab />
        </DevGate>
    );
}
