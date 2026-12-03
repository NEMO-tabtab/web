"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";

import { Card, Chip, Icon, PageHeader, PageShell, Section, Text } from "@/components/common";
import { cn } from "@/lib/cn";

import { PICTURE_MIXES, VARIANT_COUNTS, sampleVariants, type PictureMix, type SampleVariant } from "./sample";

const SIZES = [
    { id: "small", label: "작게", min: 56 },
    { id: "large", label: "크게", min: 80 },
] as const;
type SizeId = (typeof SIZES)[number]["id"];

const SHOWN = [
    { id: 8, label: "8칸까지" },
    { id: 16, label: "16칸까지" },
    { id: 0, label: "전부" },
] as const;

interface Settings {
    count: (typeof VARIANT_COUNTS)[number];
    mix: PictureMix;
    size: SizeId;
    /** 0 이면 전부 */
    shown: (typeof SHOWN)[number]["id"];
}

/** 종류 하나를 스티커 한 칸으로. 앱 화면에서는 그림만 대표 기록에서 가져온다 */
function VariantTile({ variant }: { variant: SampleVariant }) {
    const { picture } = variant;
    return (
        <li className="flex min-w-0 flex-col items-center gap-1">
            <div className="sticker checker relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-nemo bg-cream text-ink-soft">
                {picture ? (
                    <Image
                        src={picture.url}
                        alt=""
                        fill
                        unoptimized
                        sizes="80px"
                        className={picture.sticker ? "object-contain p-1" : "object-cover"}
                    />
                ) : (
                    <Icon name="box" className="text-2xl" />
                )}
                {variant.count > 1 && (
                    <span className="absolute bottom-0.5 right-0.5 rounded-full bg-ink px-1.5 font-sans text-[11px] font-bold tabular-nums leading-4 text-paper">
                        ×{variant.count}
                    </span>
                )}
            </div>
            <span className="line-clamp-2 w-full break-keep text-center text-[11px] font-bold leading-tight">
                {variant.name}
            </span>
        </li>
    );
}

function Choices<T extends string | number>({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: T;
    options: readonly { id: T; label: string }[];
    onChange: (next: T) => void;
}) {
    return (
        <div className="space-y-1.5">
            <Text size="xs" tone="muted" weight="bold">
                {label}
            </Text>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
                {options.map((option) => (
                    <Chip
                        key={String(option.id)}
                        selected={option.id === value}
                        aria-pressed={option.id === value}
                        onClick={() => onChange(option.id)}
                    >
                        {option.label}
                    </Chip>
                ))}
            </div>
        </div>
    );
}

export default function VariantLab() {
    const [settings, setSettings] = useState<Settings>({ count: 20, mix: "mixed", size: "small", shown: 0 });
    const [elapsed, setElapsed] = useState<number | null>(null);
    const startedAt = useRef<number | null>(null);

    const variants = useMemo(() => sampleVariants(settings.count, settings.mix), [settings.count, settings.mix]);
    const shown = settings.shown === 0 ? variants : variants.slice(0, settings.shown);
    const more = variants.length - shown.length;
    const total = variants.reduce((sum, variant) => sum + variant.count, 0);
    const minWidth = SIZES.find((size) => size.id === settings.size)?.min ?? 56;

    // 값을 바꾼 순간부터 두 번 그려질 때까지를 잰다. 기기마다 다르니 눈으로 본 느낌과 함께 본다
    function change(patch: Partial<Settings>) {
        startedAt.current = performance.now();
        setSettings((current) => ({ ...current, ...patch }));
    }

    useEffect(() => {
        if (startedAt.current === null) return;
        let second = 0;
        const first = requestAnimationFrame(() => {
            second = requestAnimationFrame(() => {
                if (startedAt.current !== null) setElapsed(Math.round(performance.now() - startedAt.current));
                startedAt.current = null;
            });
        });
        return () => {
            cancelAnimationFrame(first);
            cancelAnimationFrame(second);
        };
    }, [settings]);

    return (
        <PageShell className="space-y-6">
            <PageHeader
                title="시험: 종류별 스티커 칸"
                description="예시 데이터로 모양과 속도만 봐요. 내 기록은 읽지 않아요."
                backHref="/dev/lab"
            />

            <Section title="확인할 것">
                <Card padding="sm">
                    <ul className="list-disc space-y-1 pl-5">
                        <li className="break-keep text-[13px]">
                            좁은 화면에서 한 줄에 몇 칸이 들어가고 이름이 읽히는지
                        </li>
                        <li className="break-keep text-[13px]">종류가 150개여도 스크롤과 그리기가 느려지지 않는지</li>
                        <li className="break-keep text-[13px]">스티커·사진·그림 없음이 섞여도 어울리는지</li>
                        <li className="break-keep text-[13px]">‘×2’ 표시가 읽히는지</li>
                    </ul>
                </Card>
            </Section>

            <Section title="조건 바꾸기">
                <Card padding="sm" className="space-y-4">
                    <Choices
                        label="종류 수"
                        value={settings.count}
                        options={VARIANT_COUNTS.map((count) => ({ id: count, label: `${count}종` }))}
                        onChange={(count) => change({ count })}
                    />
                    <Choices
                        label="그림"
                        value={settings.mix}
                        options={PICTURE_MIXES}
                        onChange={(mix) => change({ mix })}
                    />
                    <Choices
                        label="칸 크기"
                        value={settings.size}
                        options={SIZES}
                        onChange={(size) => change({ size })}
                    />
                    <Choices
                        label="한 시리즈에 보여 줄 칸"
                        value={settings.shown}
                        options={SHOWN}
                        onChange={(next) => change({ shown: next })}
                    />
                    <Text size="xs" tone="muted" aria-live="polite">
                        {elapsed === null
                            ? "조건을 바꾸면 화면에 그려지기까지 걸린 시간이 여기에 나와요."
                            : `마지막으로 바꾼 뒤 그려지기까지 약 ${elapsed}ms`}
                    </Text>
                </Card>
            </Section>

            <Section title="이렇게 보여요" description="시리즈별 보기의 시리즈 한 장을 흉내 냈어요.">
                <div className="sticker rounded-nemo bg-paper p-4 text-ink">
                    <p className="break-keep font-display text-lg leading-snug">예시 시리즈</p>
                    <p className="mt-1 font-sans text-[13px] font-bold tabular-nums text-ink-soft">
                        모은 종류 {variants.length} · 모두 {total}개
                    </p>
                    <ul
                        className={cn("mt-3 grid gap-x-2 gap-y-3")}
                        style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${minWidth}px, 1fr))` }}
                    >
                        {shown.map((variant) => (
                            <VariantTile key={variant.key} variant={variant} />
                        ))}
                    </ul>
                    {more > 0 && <p className="mt-3 text-[12px] font-bold text-ink-soft">외 {more}종</p>}
                </div>
            </Section>
        </PageShell>
    );
}
