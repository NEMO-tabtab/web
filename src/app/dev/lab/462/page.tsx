import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import LiftLab from "./LiftLab";

export const metadata: Metadata = {
    title: "시험: 꾹 눌러 스티커 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 사진을 꾹 누르면 그 물건이 떠올라 스티커가 되는지 휴대폰에서 확인하는 시험 화면(#462).
 * 사진은 사용자가 파일로 골라 이 화면 안에서만 쓰고, 저장하지도 밖으로 보내지도 않는다. 통신은 모델 파일을 받는 것뿐이다.
 * 읽기 전용으로 보고 숨은 입구(DevGate)로 연다. 사용자의 기록 저장소는 건드리지 않는다 — 규칙은 docs/experiments.md.
 */
export default function LiftLabPage() {
    return (
        <DevGate>
            <LiftLab />
        </DevGate>
    );
}
