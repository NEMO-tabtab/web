import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import PileLab from "./PileLab";

export const metadata: Metadata = {
    title: "시험: 중복 키링 더미 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 중복 키링 더미 시험 화면(#337). 예시 그림만 쓰는 읽기 전용 화면이라 숨은 입구(DevGate)로 연다.
 * 사용자의 기록 저장소는 읽지 않는다 — 규칙은 docs/experiments.md.
 */
export default function KeyringPileLabPage() {
    return (
        <DevGate>
            <PileLab />
        </DevGate>
    );
}
