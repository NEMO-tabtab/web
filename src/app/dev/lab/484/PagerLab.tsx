"use client";

import { useState } from "react";

import { Button, Card, Chip, Heading, Icon, PageShell, Price, Text } from "@/components/common";
import { MockSticker } from "@/components/sticker/MockSticker";
import { cn } from "@/lib/cn";

import { COUNT_CHOICES, pickSamples, type Sample } from "./data";
import { VARIANTS, variantById } from "./layouts";
import { CHEW_PRESETS, springFor } from "./spring";
import { usePager, type PagerStats } from "./usePager";
import { useSystemReducedMotion } from "./useReducedMotion";

interface Show {
    photo: boolean;
    name: boolean;
    series: boolean;
    price: boolean;
}

const SHOW_LABELS: { key: keyof Show; label: string }[] = [
    { key: "photo", label: "사진" },
    { key: "name", label: "이름" },
    { key: "series", label: "시리즈" },
    { key: "price", label: "가격" },
];

/** 큰 카드 한 장. 사진이 없으면 앱의 목록과 같은 손그림 상자를 세운다 */
function BigCard({ item, show, noPhoto, index, total }: { item: Sample; show: Show; noPhoto: boolean; index: number; total: number }) {
    const hue = (index * 47 + 20) % 360;
    return (
        <div className="sticker flex h-full w-full select-none flex-col overflow-hidden rounded-nemo bg-paper">
            {show.photo && (
                <div className="relative min-h-0 flex-1" style={{ background: `hsl(${hue} 70% 91%)` }}>
                    {noPhoto ? (
                        <div className="absolute inset-0 flex items-center justify-center text-ink-soft [&_svg]:h-14 [&_svg]:w-14">
                            <Icon name="box" />
                        </div>
                    ) : (
                        <MockSticker seed={item.id} />
                    )}
                    <span className="sticker bg-paper absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                        {index + 1} / {total}
                    </span>
                </div>
            )}
            {(show.name || show.series || show.price) && (
                <div className={cn("space-y-1 px-4 py-3", !show.photo && "flex-1")}>
                    {show.series && <p className="text-[12px] font-bold text-ink-soft">{item.series}</p>}
                    {show.name && <p className="font-display text-xl leading-snug">{item.name}</p>}
                    {show.price && <Price value={item.price} size="md" />}
                </div>
            )}
        </div>
    );
}

export default function PagerLab() {
    const [variantId, setVariantId] = useState(VARIANTS[0].id);
    const [chew, setChew] = useState(55);
    const [count, setCount] = useState<number>(8);
    const [show, setShow] = useState<Show>({ photo: true, name: true, series: true, price: false });
    const [noPhoto, setNoPhoto] = useState(false);
    const [previewReduced, setPreviewReduced] = useState(false);
    const [stats, setStats] = useState<PagerStats | null>(null);

    const systemReduced = useSystemReducedMotion();
    const reduced = systemReduced || previewReduced;
    const variant = variantById(variantId);
    const items = pickSamples(count);
    const spring = springFor(chew);

    const { stageRef, cardRefs, handlers, index, goTo, box } = usePager({
        variant,
        count: items.length,
        chew,
        reduced,
        onStats: setStats,
    });
    const size = variant.cardSize({ width: box.width, height: box.height });
    const vertical = variant.axis === "y";

    return (
        <PageShell className="space-y-6">
            <header className="space-y-2">
                <Heading level={1}>시험: 최근 등록 크게 넘겨 보기</Heading>
                <Text size="sm" tone="muted">
                    홈의 &lsquo;최근 등록&rsquo;을 한 장씩 크게 보여 주고 쫀득하게 넘기는 시안(#484)이에요. 아래 상자를 손가락으로 끌어
                    넘겨 보세요. 견본 물건으로만 그리고 아무것도 저장하지 않아요. 팀이 가져오는 시안은 이 목록에 더해 같은 화면에서
                    견줘요.
                </Text>
            </header>

            <Card padding="sm" className="space-y-4">
                <section className="space-y-2" aria-label="시안">
                    <Heading level={3} as="h2">
                        시안
                    </Heading>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="시안 고르기">
                        {VARIANTS.map((each) => (
                            <Chip key={each.id} selected={each.id === variantId} onClick={() => setVariantId(each.id)}>
                                {each.title}
                            </Chip>
                        ))}
                    </div>
                    <Text size="xs" tone="muted">
                        {variant.summary}
                    </Text>
                </section>

                <section className="space-y-2" aria-label="쫀득함">
                    <Heading level={3} as="h2">
                        쫀득함
                    </Heading>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="쫀득함 고르기">
                        {CHEW_PRESETS.map((preset) => (
                            <Chip key={preset.id} selected={chew === preset.chew} onClick={() => setChew(preset.chew)}>
                                {preset.title}
                            </Chip>
                        ))}
                    </div>
                    <label className="flex items-center gap-3 text-[13px] font-bold">
                        <span className="w-10 shrink-0">단단</span>
                        <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={chew}
                            onChange={(e) => setChew(Number(e.target.value))}
                            className="min-w-0 flex-1 accent-[var(--color-ink)]"
                            aria-label="쫀득함"
                        />
                        <span className="w-10 shrink-0 text-right">말랑</span>
                    </label>
                    <Text size="xs" tone="muted">
                        튕김 {Math.round((1 - spring.ratio) * 100)}% · 늘어남 {Math.round(spring.jelly * 14)}%. 놓으면 카드가 붙으면서
                        {reduced ? " (움직임 줄이기가 켜져 있어서 튕기지 않고 바로 붙어요)" : " 목표를 지나쳤다가 돌아와요"}.
                    </Text>
                </section>

                <section className="space-y-2" aria-label="카드에 보일 것">
                    <Heading level={3} as="h2">
                        카드에 보일 것
                    </Heading>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="카드에 보일 것 고르기">
                        {SHOW_LABELS.map(({ key, label }) => (
                            <Chip
                                key={key}
                                selected={show[key]}
                                onClick={() => setShow((prev) => ({ ...prev, [key]: !prev[key] }))}
                            >
                                {label}
                            </Chip>
                        ))}
                        <Chip selected={noPhoto} onClick={() => setNoPhoto((prev) => !prev)}>
                            사진 없는 물건
                        </Chip>
                    </div>
                </section>

                <section className="space-y-2" aria-label="물건 수">
                    <Heading level={3} as="h2">
                        물건 수
                    </Heading>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="물건 수 고르기">
                        {COUNT_CHOICES.map((choice) => (
                            <Chip key={choice} selected={choice === count} onClick={() => setCount(choice)}>
                                {choice}개
                            </Chip>
                        ))}
                    </div>
                </section>

                <section className="space-y-1" aria-label="움직임 줄이기">
                    <Chip selected={previewReduced} onClick={() => setPreviewReduced((prev) => !prev)}>
                        움직임 줄이기 미리 보기
                    </Chip>
                    <Text size="xs" tone="muted">
                        {systemReduced
                            ? "이 기기에서 움직임 줄이기가 켜져 있어요."
                            : "기기 설정이 꺼져 있어도 켠 것처럼 볼 수 있어요. 켜면 스프링과 늘어남 없이 바로 붙어요."}
                    </Text>
                </section>
            </Card>

            {/* 홈에 넣었을 때의 모습 — 제목 줄과 같은 폭의 한 단 */}
            <section aria-label="홈에 넣었을 때" className="space-y-2">
                <div className="flex items-end justify-between">
                    <Heading level={2}>최근 등록</Heading>
                    <span className="text-[12px] font-bold text-ink-soft">전체 보기 →</span>
                </div>

                <div
                    ref={stageRef}
                    role="group"
                    aria-roledescription="carousel"
                    aria-label="최근 등록한 물건"
                    tabIndex={0}
                    className={cn(
                        "relative overflow-hidden rounded-nemo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink",
                        // 손가락이 움직이는 쪽은 우리가 받고, 다른 쪽은 화면 스크롤에 맡긴다
                        vertical ? "touch-pan-x" : "touch-pan-y",
                    )}
                    style={{ height: variant.stageHeight }}
                    {...handlers}
                >
                    {items.length === 0 && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
                            <p className="font-display text-lg">아직 등록한 물건이 없어요</p>
                            <p className="text-sm text-ink-soft">처음 담으면 여기에 크게 보여요.</p>
                        </div>
                    )}
                    {box.width > 0 &&
                        items.map((item, i) => (
                            <div
                                key={item.id}
                                ref={(el) => {
                                    cardRefs.current[i] = el;
                                }}
                                aria-roledescription="slide"
                                aria-label={`${i + 1} / ${items.length}`}
                                aria-hidden={i !== index}
                                className="absolute inset-0 m-auto will-change-transform"
                                style={{ width: size.width, height: size.height }}
                            >
                                <BigCard item={item} show={show} noPhoto={noPhoto} index={i} total={items.length} />
                            </div>
                        ))}
                </div>

                {items.length > 1 && (
                    <div className="flex items-center justify-between gap-3">
                        <Button variant="secondary" size="sm" disabled={index === 0} onClick={() => goTo(index - 1)}>
                            이전
                        </Button>
                        <div className="flex min-w-0 flex-wrap items-center justify-center gap-1.5" aria-hidden>
                            {items.map((item, i) => (
                                <span
                                    key={item.id}
                                    className={cn(
                                        "h-2 w-2 rounded-full border border-ink",
                                        i === index ? "bg-ink" : "bg-paper",
                                    )}
                                />
                            ))}
                        </div>
                        <Button variant="secondary" size="sm" disabled={index === items.length - 1} onClick={() => goTo(index + 1)}>
                            다음
                        </Button>
                    </div>
                )}
                <Text size="xs" tone="muted" role="status">
                    {items.length > 0 ? `${index + 1} / ${items.length}번째` : "물건 없음"}
                    {stats ? ` · 마지막 움직임: 초당 ${stats.avgFps}장, 가장 느린 한 장 ${stats.worstMs}ms (${stats.frames}장)` : ""}
                </Text>
            </section>

            <Card padding="sm" className="space-y-1">
                <Heading level={3} as="h2">
                    이 시험 화면에서 보는 것
                </Heading>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                    <li>손으로 끌 때 따라오는 느낌과, 놓았을 때 붙는 느낌이 쫀득한가</li>
                    <li>끝 카드를 더 끌었을 때 늘어났다 돌아오는 것이 어색하지 않은가</li>
                    <li>휴대폰에서 끊기지 않는가(위 &lsquo;초당 장수&rsquo;)</li>
                    <li>물건이 하나뿐이거나 없을 때, 사진이 없을 때의 모습</li>
                </ul>
            </Card>
        </PageShell>
    );
}
