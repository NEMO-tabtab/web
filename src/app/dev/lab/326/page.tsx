import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import CameraLab from "./CameraLab";

export const metadata: Metadata = {
    title: "시험: 앱 안 카메라로 연속 촬영 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 앱 안 카메라 연속 촬영 시험 화면(#326). 사진을 밖으로 보내지도 저장하지도 않고 이 화면 안에서만 들고 있으므로
 * 읽기 전용으로 보고 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소도 건드리지 않는다 — 규칙은 docs/experiments.md.
 */
export default function CameraBurstLabPage() {
    return (
        <DevGate>
            <CameraLab />
        </DevGate>
    );
}
