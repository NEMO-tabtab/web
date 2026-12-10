"use client";

import { useEffect, useState } from "react";

import { Chip, PageHeader, PageShell, Price, Section } from "@/components/common";
import { Tabs } from "@/components/common/Tabs";

import { CANDIDATES, findCandidate, isFontId, type CandidateId, type FontId } from "./candidates";
import { FontScope } from "./FontScope";
import { LAB_CSS } from "./fonts";
import { SampleScreen } from "./SampleScreen";

export default function FontLab() {
    const [picked, setPicked] = useState<CandidateId>("mix");
    const [view, setView] = useState<"now" | "picked">("picked");
    // 주소에 ?only=<글꼴> 을 붙이면 예시 화면 하나만 그린다 — 비교 그림을 찍고 받는 용량을 잴 때 쓴다.
    // 주소를 읽기 전(undefined)에는 아무것도 그리지 않는다. 먼저 전체를 그리면 다른 글꼴까지 받는다
    const [only, setOnly] = useState<FontId | null | undefined>(undefined);

    useEffect(() => {
        const value = new URLSearchParams(window.location.search).get("only");
        setOnly(isFontId(value) ? value : null);
    }, []);

    if (only === undefined) return null;

    if (only) {
        return (
            <main className="lab464 mx-auto w-full max-w-[390px]">
                <style>{LAB_CSS}</style>
                <FontScope font={only}>
                    <SampleScreen />
                </FontScope>
            </main>
        );
    }

    const candidate = findCandidate(picked);

    return (
        <PageShell className="lab464 space-y-6">
            <style>{LAB_CSS}</style>
            <PageHeader
                title="시험: 읽기 쉬운 글꼴"
                description="후보를 눌러 지금 글꼴(개구)과 견줘 보세요. 앱 화면은 바뀌지 않아요."
                backHref="/dev/lab"
            />

            <div className="sticky top-0 z-10 -mx-4 border-b-2 border-ink bg-paper px-4 py-2.5">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="후보 글꼴">
                    {CANDIDATES.map((item) => (
                        <Chip
                            key={item.id}
                            selected={item.id === picked}
                            onClick={() => {
                                setPicked(item.id);
                                setView("picked");
                            }}
                        >
                            {item.chip}
                        </Chip>
                    ))}
                </div>
            </div>

            <Section title={candidate.name} description={candidate.note}>
                <div className="grid grid-cols-2 gap-2">
                    <Column font="now" title="지금" />
                    <Column font={picked} title={candidate.chip} />
                </div>
            </Section>

            <Section title="앱 화면으로 보기" description="같은 자리에서 번갈아 눌러 보면 차이가 잘 보여요.">
                <div className="space-y-3">
                    <Tabs
                        items={[
                            { value: "now", label: "지금" },
                            { value: "picked", label: candidate.chip },
                        ]}
                        value={view}
                        onChange={setView}
                        aria-label="보기"
                    />
                    <div className="sticker overflow-hidden rounded-nemo">
                        <FontScope font={view === "now" ? "now" : picked}>
                            <SampleScreen />
                        </FontScope>
                    </div>
                </div>
            </Section>
        </PageShell>
    );
}

/** 좁은 화면에서도 나란히 보이는 짧은 비교 칸 — 제목, 금액 줄, 작은 글자, 설명 문장 */
function Column({ font, title }: { font: FontId; title: string }) {
    return (
        <div className="sticker flex min-w-0 flex-col overflow-hidden rounded-nemo">
            <p className="border-b-2 border-ink bg-cream px-2.5 py-1 text-xs font-bold">{title}</p>
            <FontScope font={font} className="space-y-2 p-2.5">
                <p className="font-display text-[15px] leading-snug">지금까지 기록한 내 자산</p>
                <div className="flex flex-col items-end">
                    <Price value={1284500} size="md" />
                    <Price value={111000} size="md" />
                    <Price value={8700} size="md" />
                </div>
                <p className="text-[11.5px] text-ink-mid">홍대 가챠샵에서 뽑았어요</p>
                <p className="text-xs leading-relaxed text-ink-soft">
                    삭제하면 사진과 메모가 함께 지워지고, 되돌릴 수 없어요.
                </p>
                <p className="text-[10.5px] text-ink-soft">홈 · 굿즈 · 등록 · 지도 · 마이</p>
            </FontScope>
        </div>
    );
}
