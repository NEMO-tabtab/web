import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import FontLab from "./FontLab";

export const metadata: Metadata = {
    title: "시험: 읽기 쉬운 글꼴 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 지금 글꼴(개구)과 읽기 쉬운 후보를 같은 화면 조각으로 견주는 시험 화면(#464).
 * 예시만 그리는 읽기 전용 화면이라 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소는 읽지 않는다 — 규칙은 docs/experiments.md.
 */
export default function FontLabPage() {
    return (
        <DevGate>
            <FontLab />
        </DevGate>
    );
}
