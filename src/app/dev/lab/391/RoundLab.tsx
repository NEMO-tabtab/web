"use client";

import { useState } from "react";

import { Card, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";

import { FILTER_IDS, MODES, RADIUS_STEPS, ROUND_CSS, findMode, type RoundMode } from "./modes";
import { PerfBench } from "./PerfBench";
import { SampleScreen } from "./SampleScreen";

const CHECKS = [
    "같은 화면에서 모서리 모양만 달라진 것을 번갈아 보고, 어느 쪽이 더 정돈돼 보이는지",
    "손글씨형의 흔들리는 선이 글자와 함께 있을 때 지저분하지 않은지, 서비스 분위기에 맞는지",
    "아래 ‘성능 재 보기’에서 손글씨형이 긴 목록을 쓸 때 버벅이지 않는지(휴대폰에서 눌러 보세요)",
];

const VIEWS = [
    { id: "flip", label: "한 장씩 넘겨 보기" },
    { id: "stack", label: "모아 보기" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

export default function RoundLab() {
    const [view, setView] = useState<ViewId>("flip");
    const [selected, setSelected] = useState<RoundMode>("now");
    const current = findMode(selected);

    return (
        <PageShell className="space-y-8">
            <style>{ROUND_CSS}</style>
            {/* 손글씨형이 쓰는 필터 — 선 모양을 따라 살짝 흔든다. 앱의 다른 화면은 이 필터를 쓰지 않는다 */}
            <svg aria-hidden="true" width="0" height="0" className="absolute">
                <filter id={FILTER_IDS.a} x="-3%" y="-18%" width="106%" height="136%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="5" result="n" />
                    <feDisplacementMap
                        in="SourceGraphic"
                        in2="n"
                        scale="3.2"
                        xChannelSelector="R"
                        yChannelSelector="G"
                    />
                </filter>
                <filter id={FILTER_IDS.b} x="-3%" y="-18%" width="106%" height="136%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.026" numOctaves="2" seed="11" result="n" />
                    <feDisplacementMap
                        in="SourceGraphic"
                        in2="n"
                        scale="3.2"
                        xChannelSelector="R"
                        yChannelSelector="G"
                    />
                </filter>
                <filter id={FILTER_IDS.lite} x="-3%" y="-18%" width="106%" height="136%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="1" seed="3" result="n" />
                    <feDisplacementMap
                        in="SourceGraphic"
                        in2="n"
                        scale="2.6"
                        xChannelSelector="R"
                        yChannelSelector="G"
                    />
                </filter>
            </svg>

            <PageHeader
                title="시험: 둥근 모서리와 손글씨형"
                description="같은 샘플 화면을 지금 / 정리한 둥글기 / 손글씨형으로 번갈아 봐요. 앱 화면은 바뀌지 않아요."
                backHref="/dev/lab"
            />

            <Card padding="sm" className="space-y-2">
                <Text size="sm" weight="bold">
                    무엇을 보면 되나요?
                </Text>
                <ul className="list-disc space-y-1 pl-5">
                    {CHECKS.map((check) => (
                        <li key={check}>
                            <Text size="xs" tone="muted" as="span">
                                {check}
                            </Text>
                        </li>
                    ))}
                </ul>
            </Card>

            <Section
                title="지금의 모서리"
                description="같은 먹선 상자인데 모서리 모양이 종류마다 달라요. 아래 네 가지가 지금 섞여 있어요."
            >
                <Card padding="sm" className="space-y-3">
                    <div className="grid grid-cols-2 items-center gap-3">
                        <div className="sticker rounded-nemo bg-paper px-3 py-3 text-xs">
                            <p className="font-bold">카드·버튼</p>
                            <p className="text-ink-soft">모서리마다 다르게 둥글어요</p>
                        </div>
                        <div className="space-y-1">
                            <input readOnly aria-label="입력 칸 모양" className="field text-xs" value="입력 칸" />
                            <p className="text-[11px] text-ink-soft">입력 칸은 또 다르게</p>
                        </div>
                        <div className="rounded-nemo border border-line bg-cream px-3 py-3 text-xs">
                            <p className="font-bold">가라앉은 면</p>
                            <p className="text-ink-soft">네 모서리가 같아요</p>
                        </div>
                        <div className="space-y-1">
                            <span className="sticker inline-block rounded-full bg-paper px-3.5 py-1.5 text-xs font-bold">
                                알약
                            </span>
                            <p className="text-[11px] text-ink-soft">칩·딱지·둥근 버튼</p>
                        </div>
                    </div>
                    <Text size="xs" tone="muted">
                        앱 코드에서 센 값: 손으로 그린 사각형(카드·버튼·입력 칸 등) 119곳, 알약 47곳, 그 밖 4곳.
                    </Text>
                </Card>
            </Section>

            <Section title="정리한 둥글기의 단계" description="네 모서리가 모두 같은 곡선 세 가지와 알약으로 통일해요.">
                <Card padding="sm">
                    <div className="grid grid-cols-4 gap-2">
                        {RADIUS_STEPS.map((step) => (
                            <div key={step.id} className="space-y-1.5 text-center">
                                <div
                                    aria-hidden="true"
                                    className="mx-auto h-14 w-14"
                                    style={{ border: "2px solid var(--color-ink)", borderRadius: step.px }}
                                />
                                <p className="text-xs font-bold">
                                    {step.label} {step.px}
                                </p>
                            </div>
                        ))}
                        <div className="space-y-1.5 text-center">
                            <div
                                aria-hidden="true"
                                className="mx-auto h-14 w-14"
                                style={{ border: "2px solid var(--color-ink)", borderRadius: 9999 }}
                            />
                            <p className="text-xs font-bold">알약</p>
                        </div>
                    </div>
                    <ul className="mt-3 space-y-0.5">
                        {RADIUS_STEPS.map((step) => (
                            <li key={step.id}>
                                <Text size="xs" tone="muted">
                                    {step.label}({step.px}px): {step.use}
                                </Text>
                            </li>
                        ))}
                        <li>
                            <Text size="xs" tone="muted">
                                알약: 칩, 딱지, 둥근 버튼
                            </Text>
                        </li>
                    </ul>
                </Card>
            </Section>

            <Section
                title="샘플 화면"
                description="앱의 부품을 그대로 쓰고 모서리만 바꿨어요. 선과 모서리를 특히 봐 주세요."
            >
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="보는 방법">
                    {VIEWS.map((item) => (
                        <Chip key={item.id} selected={item.id === view} onClick={() => setView(item.id)}>
                            {item.label}
                        </Chip>
                    ))}
                </div>
                {view === "flip" ? (
                    <>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="모서리 후보">
                            {MODES.map((mode) => (
                                <Chip
                                    key={mode.id}
                                    selected={mode.id === selected}
                                    onClick={() => setSelected(mode.id)}
                                >
                                    {mode.label}
                                </Chip>
                            ))}
                        </div>
                        <Text size="xs" tone="muted">
                            {current.note}
                        </Text>
                        <SampleScreen mode={selected} />
                    </>
                ) : (
                    <div className="grid gap-5 lg:grid-cols-2">
                        {MODES.map((mode) => (
                            <div key={mode.id} className="space-y-1.5">
                                <Text size="sm" weight="bold">
                                    {mode.label}
                                </Text>
                                <Text size="xs" tone="muted">
                                    {mode.note}
                                </Text>
                                <SampleScreen mode={mode.id} />
                            </div>
                        ))}
                    </div>
                )}
            </Section>

            <Section
                title="성능 재 보기"
                description="손글씨형은 선마다 필터를 써서, 목록이 길어지면 느려질 수 있어요. 지금 이 기기에서 직접 재 봐요."
            >
                <PerfBench />
            </Section>
        </PageShell>
    );
}
