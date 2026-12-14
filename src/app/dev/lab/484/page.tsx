import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import PagerLab from "./PagerLab";

export const metadata: Metadata = {
    title: "시험: 최근 등록 크게 넘겨 보기 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 홈의 최근 등록을 한 장씩 크게 넘겨 보는 시안과 쫀득한 넘김을 견주는 시험 화면(#484).
 * 견본 물건으로 움직임만 보여 줄 뿐 아무것도 저장하거나 보내지 않으므로 읽기 전용으로 보고 숨은 입구(DevGate)로 연다.
 * 사용자의 기록 저장소도 읽지 않는다 — 규칙은 docs/experiments.md. 팀이 가져오는 시안은 `layouts.ts` 에 더한다.
 */
export default function PagerLabPage() {
    return (
        <DevGate>
            <PagerLab />
        </DevGate>
    );
}
