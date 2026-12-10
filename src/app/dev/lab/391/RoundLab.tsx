"use client";

import { useState } from "react";

import { Card, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";

import {
    DEFAULT_WOBBLE,
    FILTER_IDS,
    FILTER_MARGIN_X_PERCENT,
    MODES,
    RADIUS_STEPS,
    ROUND_CSS,
    WOBBLE_STEPS,
    findMode,
    findWobble,
    type RoundMode,
    type WobbleFilter,
    type WobbleId,
} from "./modes";
import { PerfBench } from "./PerfBench";
import { SampleScreen } from "./SampleScreen";

const CHECKS = [
    "같은 화면에서 모서리 모양만 달라진 것을 번갈아 보고, 어느 쪽이 더 정돈돼 보이는지",
    "손글씨형의 흔들리는 선이 글자와 함께 있을 때 지저분하지 않은지, 서비스 분위기에 맞는지",
    "‘삐뚤기’를 지금 정도 / 조금 더 / 많이로 바꿔 보며, 서비스에 맞는 삐뚤기가 어디까지인지",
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
    const [wobbleId, setWobbleId] = useState<WobbleId>(DEFAULT_WOBBLE);
    const current = findMode(selected);
    const wobble = findWobble(wobbleId);

    return (
        <PageShell className="space-y-8">
            <style>{ROUND_CSS}</style>
            {/* 손글씨형이 쓰는 필터 — 선 모양을 따라 흔든다. 앱의 다른 화면은 이 필터를 쓰지 않는다 */}
            <svg aria-hidden="true" width="0" height="0" className="absolute">
                <WobbleFilterDef id={FILTER_IDS.a} filter={wobble.a} seed={5} octaves={2} />
                <WobbleFilterDef id={FILTER_IDS.b} filter={wobble.b} seed={11} octaves={2} />
                <WobbleFilterDef id={FILTER_IDS.lite} filter={wobble.lite} seed={3} octaves={1} />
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
                <div className="space-y-1.5">
                    <Text size="xs" weight="bold">
                        삐뚤기
                    </Text>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="삐뚤기">
                        {WOBBLE_STEPS.map((step) => (
                            <Chip key={step.id} selected={step.id === wobbleId} onClick={() => setWobbleId(step.id)}>
                                {step.label}
                            </Chip>
                        ))}
                    </div>
                    <Text size="xs" tone="muted">
                        {wobble.note} 손글씨형을 고른 곳에만 보여요.
                    </Text>
                </div>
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

/** 선을 흔드는 필터 하나. 가로 여백을 넉넉히 잡아, 좁은 알약에서도 흔들린 선이 잘리지 않게 한다 */
function WobbleFilterDef({
    id,
    filter,
    seed,
    octaves,
}: {
    id: string;
    filter: WobbleFilter;
    seed: number;
    octaves: number;
}) {
    return (
        <filter
            id={id}
            x={`-${FILTER_MARGIN_X_PERCENT}%`}
            y="-18%"
            width={`${100 + FILTER_MARGIN_X_PERCENT * 2}%`}
            height="136%"
        >
            <feTurbulence
                type="fractalNoise"
                baseFrequency={filter.frequency}
                numOctaves={octaves}
                seed={seed}
                result="n"
            />
            <feDisplacementMap
                in="SourceGraphic"
                in2="n"
                scale={filter.scale}
                xChannelSelector="R"
                yChannelSelector="G"
            />
        </filter>
    );
}
