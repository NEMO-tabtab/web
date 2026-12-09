import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import MapLab from "./MapLab";

export const metadata: Metadata = {
    title: "시험: 캐릭터 지도 핀 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 글자 중심인 지금의 지도 핀과 캐릭터를 쓴 핀 시안을 가짜 지도 위에서 견주는 시험 화면(#392).
 * 예시만 그리는 읽기 전용 화면이라 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소는 읽지 않는다 — 규칙은 docs/experiments.md.
 */
export default function MapPinLabPage() {
    return (
        <DevGate>
            <MapLab />
        </DevGate>
    );
}
