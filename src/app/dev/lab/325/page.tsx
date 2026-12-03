import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DEV_TOOLS_ALWAYS_ON } from "@/lib/devTools";

import ModelCompareLab from "./ModelCompareLab";

export const metadata: Metadata = {
    title: "시험: AI 모델 비교 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * AI 모델 비교 시험 화면(#325). 사진을 AI 로 보내므로 숨은 입구가 아니라 환경변수로만 연다 —
 * 개발 서버이거나 시험용 배포(`NEXT_PUBLIC_ENABLE_DEV_TOOLS=true`)에서만. 규칙은 docs/experiments.md 의 E3.
 * 사진은 저장하지 않고, 사용자의 기록 저장소도 읽지 않는다(E4).
 */
export default function ModelCompareLabPage() {
    if (!DEV_TOOLS_ALWAYS_ON) notFound();
    return <ModelCompareLab />;
}
