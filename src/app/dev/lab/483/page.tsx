import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import MultiGoodsLab from "./MultiGoodsLab";

export const metadata: Metadata = {
    title: "시험: 한 사진에서 여러 굿즈 찾기 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 한 사진에서 물건 후보를 여러 개 찾아 고르는 시험 화면(#483). 사진은 사용자가 파일로 골라 이 화면 안에서만 쓰고,
 * 기기 안의 모델로만 읽으며 저장하지도 밖으로 보내지도 않는다. 읽기 전용으로 보고 숨은 입구(DevGate)로 연다.
 * 사용자의 기록 저장소(등록 대기함 포함)도 건드리지 않는다 — 규칙은 docs/experiments.md.
 */
export default function MultiGoodsLabPage() {
    return (
        <DevGate>
            <MultiGoodsLab />
        </DevGate>
    );
}
