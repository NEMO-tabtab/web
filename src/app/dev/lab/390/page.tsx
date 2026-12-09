import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import ColorLab from "./ColorLab";

export const metadata: Metadata = {
    title: "시험: 색 후보와 글자 대비 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 중간색을 더하고 순수한 흰색·검정을 부드럽게 한 색 후보를 같은 샘플 화면에 입혀 견주는 시험 화면(#390).
 * 예시만 그리는 읽기 전용 화면이라 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소는 읽지 않는다 — 규칙은 docs/experiments.md.
 */
export default function ColorLabPage() {
    return (
        <DevGate>
            <ColorLab />
        </DevGate>
    );
}
