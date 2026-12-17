import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import CommunityLab from "./CommunityLab";

export const metadata: Metadata = {
    title: "시험: 함께 만드는 굿즈 정보 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 시리즈·캐릭터 정보를 누구나 등록하고, 고치기 제안을 좌우로 견주어 뽑는 시험 화면(#503). 서버 없이 이 기기에서만 도는
 * 화면이라 숨은 입구(DevGate)로 연다. 적은 것은 이 기기의 시험용 저장소에만 남고 아무 데도 보내지 않는다.
 * 사용자의 기록 저장소는 읽지 않는다 — 규칙은 docs/experiments.md.
 */
export default function CommunityLabPage() {
    return (
        <DevGate>
            <CommunityLab />
        </DevGate>
    );
}
