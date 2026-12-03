import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import VariantLab from "./VariantLab";

export const metadata: Metadata = {
    title: "시험: 종류별 스티커 칸 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 종류별 스티커 칸 시험 화면(#285). 예시 데이터만 그리는 읽기 전용 화면이라 숨은 입구(DevGate)로 연다.
 * 사용자의 기록 저장소는 읽지 않는다 — 규칙은 docs/experiments.md.
 */
export default function VariantStickerLabPage() {
    return (
        <DevGate>
            <VariantLab />
        </DevGate>
    );
}
