import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import BenchLab from "./BenchLab";

export const metadata: Metadata = {
    title: "시험: 누끼 잣대와 방법 비교 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 누끼 시험 화면(#380). 시험 사진은 사용자가 파일로 골라 이 화면 안에서만 쓰고, 저장하지도 밖으로 보내지도 않는다.
 * 읽기 전용으로 보고 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소도 건드리지 않는다 — 규칙은 docs/experiments.md.
 */
export default function CutoutBenchLabPage() {
    return (
        <DevGate>
            <BenchLab />
        </DevGate>
    );
}
