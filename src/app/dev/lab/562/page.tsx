import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import TutorialLab from "./TutorialLab";

export const metadata: Metadata = {
    title: "시험: 처음 쓰는 사람을 위한 사용법 안내 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 처음 쓰는 사람을 위한 사용법 안내의 시험 화면(#562). 소개 카드, 기능을 처음 쓸 때 한 번 나오는 안내,
 * 견본 사진으로 연습하기를 모의 화면에서 본다. 사진은 그림이고 아무것도 기록하지 않는다.
 * 이 시험의 '본 안내'만 localStorage 한 칸에 적고, 사용자의 기록 저장소는 건드리지 않는다 — 규칙은 docs/experiments.md.
 * 읽기만 하는 화면으로 보고 숨은 입구(DevGate)로 연다.
 */
export default function TutorialLabPage() {
    return (
        <DevGate>
            <TutorialLab />
        </DevGate>
    );
}
