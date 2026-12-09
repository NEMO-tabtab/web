import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import SaveMotionLab from "./SaveMotionLab";

export const metadata: Metadata = {
    title: "시험: 저장하는 순간의 움직임 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 저장하는 순간의 움직임 시험 화면(#387). 가짜 등록 화면에서 움직임만 보여 줄 뿐 아무것도 저장하거나 보내지 않으므로
 * 읽기 전용으로 보고 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소도 건드리지 않는다 — 규칙은 docs/experiments.md.
 */
export default function SaveMotionLabPage() {
    return (
        <DevGate>
            <SaveMotionLab />
        </DevGate>
    );
}
