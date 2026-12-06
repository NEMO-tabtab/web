"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Badge, Card, Chip, Icon, PageHeader, PageShell, Section, Text } from "@/components/common";
import { cn } from "@/lib/cn";

import { CurrentShelf } from "./CurrentShelf";
import { ShopListPreview } from "./ShopListPreview";
import { PICTURE_MIXES, VARIANT_COUNTS, sampleVariants, type PictureMix } from "./sample";
import { MoreTile, VariantTile, type SlotLook } from "./VariantTile";

const LOOKS = [
    { id: "album", label: "앨범 칸" },
    { id: "checker", label: "체크무늬 칸" },
] as const satisfies readonly { id: SlotLook; label: string }[];

const SIZES = [
    { id: "small", label: "작게", min: 56 },
    { id: "medium", label: "보통", min: 72 },
    { id: "large", label: "크게", min: 96 },
] as const;
type SizeId = (typeof SIZES)[number]["id"];

const SHOWN = [
    { id: 8, label: "8칸까지" },
    { id: 12, label: "12칸까지" },
    { id: 0, label: "전부" },
] as const;

interface Settings {
    count: (typeof VARIANT_COUNTS)[number];
    mix: PictureMix;
    look: SlotLook;
    size: SizeId;
    /** 0 이면 전부 */
    shown: (typeof SHOWN)[number]["id"];
}

const CHECKS = [
    "종류마다 그림 한 칸이라 무엇을 모았는지 한눈에 들어오는지",
    "그림이 없는 종류를 채운 캐릭터 시안이 어울리는지(‘전부 그림 없음’으로 바꿔 보세요)",
    "가게 목록: 제안 A(줄에 대표 스티커)와 제안 B(열면 종류별 스티커)가 읽히는지, 더 좋은 방법이 있는지",
    "한 줄에 들어가는 칸 수와 이름이 읽히는지",
    "‘앨범 칸’과 ‘체크무늬 칸’ 중 어느 쪽이 나은지",
    "몇 칸까지 보여 주고 나머지를 ‘외 n종’으로 접을지",
    "종류가 150개여도 스크롤이 부드러운지",
];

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
    const [settings, setSettings] = useState<Settings>({
        count: 20,
        mix: "mixed",
        look: "album",
        size: "medium",
        shown: 8,
    });
    const [elapsed, setElapsed] = useState<number | null>(null);
    const startedAt = useRef<number | null>(null);

    const variants = useMemo(() => sampleVariants(settings.count, settings.mix), [settings.count, settings.mix]);
    // 접을 때는 '외 n종' 칸도 한 칸으로 세어, 줄이 꽉 차게 한다
    const folds = settings.shown !== 0 && variants.length > settings.shown;
    const shown = folds ? variants.slice(0, settings.shown - 1) : variants;
    const more = variants.length - shown.length;
    const total = variants.reduce((sum, variant) => sum + variant.count, 0);
    const minWidth = SIZES.find((size) => size.id === settings.size)?.min ?? 72;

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
        <PageShell className="space-y-8">
            <PageHeader
                title="시험: 종류별 스티커 칸"
                description="시리즈마다 모은 종류를 글자 대신 스티커 한 칸씩으로 보여 주려는 실험이에요. 도감과 가게의 가챠 리스트에 써요."
                backHref="/dev/lab"
            />

            <Section
                title="지금과 바꾼 모습"
                description="같은 시리즈를 두 가지로 그렸어요. 그림은 예시이고 내 기록은 읽지 않아요."
            >
                <div className="space-y-2">
                    <Badge variant="neutral">지금</Badge>
                    <CurrentShelf variants={variants} />
                    <Text size="xs" tone="muted">
                        그림은 시리즈에 하나, 종류는 글자로만 나와요.
                    </Text>
                </div>

                <div className="space-y-2">
                    <Badge variant="ink">바꾸면</Badge>
                    <div className="sticker rounded-nemo bg-paper p-4 text-ink">
                        <div className="flex items-center gap-3">
                            <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 break-keep font-display text-lg leading-snug">예시 시리즈</p>
                                <p className="mt-1 font-sans text-[13px] font-bold tabular-nums text-ink-soft">
                                    모은 종류 {variants.length} · 모두 {total}개
                                </p>
                            </div>
                            <Icon name="chevron-right" className="shrink-0 text-xl text-ink-soft" />
                        </div>
                        <ul
                            className={cn("mt-3 grid gap-x-2 gap-y-3", settings.look === "album" && "paste-grid")}
                            style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${minWidth}px, 1fr))` }}
                        >
                            {shown.map((variant) => (
                                <VariantTile key={variant.key} variant={variant} look={settings.look} />
                            ))}
                            {folds && <MoreTile more={more} />}
                        </ul>
                    </div>
                    <Text size="xs" tone="muted">
                        종류마다 스티커 한 칸. 칸은 자동으로 놓여요. 도감이라 같은 종류를 여러 개 가졌는지는 보이지
                        않아요. 그림이 없는 종류는 캐릭터 시안이 채워요.
                    </Text>
                </div>
            </Section>

            <Section
                title="가게의 가챠 리스트에서"
                description="가게 지도 아래의 기기 목록과 기기 상세에도 스티커를 써요. 두 가지 방법을 나란히 놓았어요."
            >
                <ShopListPreview mix={settings.mix} look={settings.look} />
            </Section>

            <Section title="조건 바꿔 보기" description="바꾸면 위의 ‘바꾸면’ 그림이 바로 달라져요.">
                <Card padding="sm" className="space-y-4">
                    <Choices
                        label="종류 수"
                        value={settings.count}
                        options={VARIANT_COUNTS.map((count) => ({ id: count, label: `${count}종` }))}
                        onChange={(count) => change({ count })}
                    />
                    <Choices
                        label="칸 모양"
                        value={settings.look}
                        options={LOOKS}
                        onChange={(look) => change({ look })}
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

            <Section title="휴대폰에서 확인할 것">
                <Card padding="sm">
                    <ol className="list-decimal space-y-1.5 pl-5">
                        {CHECKS.map((check) => (
                            <li key={check} className="break-keep text-[13px]">
                                {check}
                            </li>
                        ))}
                    </ol>
                </Card>
            </Section>
        </PageShell>
    );
}
