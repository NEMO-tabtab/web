import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import HintModeLab from "./HintModeLab";

export const metadata: Metadata = {
    title: "시험: 설명 끄기 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 설명 끄기 시험 화면(#352). 설명 보이기 모드를 이 기기에만 적고 사용자의 기록 저장소도, 서버도 건드리지 않으므로
 * 읽기 전용으로 보고 숨은 입구(DevGate)로 연다. 규칙은 docs/experiments.md.
 */
export default function HintModeLabPage() {
    return (
        <DevGate>
            <HintModeLab />
        </DevGate>
    );
}
