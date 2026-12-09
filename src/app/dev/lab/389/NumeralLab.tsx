"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { Button, Card, Chip, Input, PageHeader, PageShell, Section, Text } from "@/components/common";
import { cn } from "@/lib/cn";
import { formatWon } from "@/lib/format";

import { firstFamily, readFaceRules, sizeOfFile } from "./faces";
import { LAB_FONT_VARIABLES } from "./fonts";
import { cellEm, formatKb, isEvenWidth, neededFaces, widthSpread, type WidthSpread } from "./measure";
import {
    BARCODES,
    CONFUSING_PAIRS,
    DIGITS,
    GAEGU_WEIGHTS,
    NOTO_WEIGHTS,
    SENTENCES,
    SENTENCE_SIZES,
    SMALL_SIZES,
    STACKED_AMOUNTS,
    VARIANTS,
    findVariant,
    type NumberVariant,
    type SentenceSize,
    type SmallSize,
    type VariantId,
} from "./variants";

const CHECKS = [
    "0~9와 쉼표가 손글씨로도 헷갈리지 않는지 — 특히 1과 7, 0과 6, 3과 8",
    "12px 안팎의 작은 금액·날짜·바코드 번호가 읽히는지",
    "세로로 쌓은 금액의 쉼표와 자릿수가 가지런한지 — 어긋나면 ‘자릿수 칸 맞추기’를 켜 보세요",
];

/** 숫자 폭을 잴 때 쓰는 글자 크기(px) */
const PROBE_SIZE = 40;

/** 한 후보로 글자를 그릴 때의 스타일. 숫자와 한글에 같은 글꼴 목록을 건다 */
function faceOf(variant: NumberVariant, size: number, extra?: CSSProperties): CSSProperties {
    return {
        fontFamily: variant.family,
        fontWeight: variant.weight,
        fontSize: size,
        fontVariantNumeric: "tabular-nums",
        lineHeight: 1.25,
        ...extra,
    };
}

/** 단위 글자(원·개)는 숫자보다 가볍고 작게 — 앱의 금액 표시와 같은 모양이다 */
const unitFace = (variant: NumberVariant, size: number): CSSProperties => ({
    fontFamily: variant.family,
    fontWeight: variant.weight === 700 ? 500 : 400,
    fontSize: size,
});

/** 후보마다 한 줄씩 — 왼쪽에 이름, 오른쪽에 같은 내용을 그 글꼴로 */
function Compare({
    variants,
    children,
}: {
    variants: readonly NumberVariant[];
    children: (variant: NumberVariant) => ReactNode;
}) {
    return (
        <Card padding="none" className="divide-y divide-line overflow-hidden">
            {variants.map((variant) => (
                <div key={variant.id} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="w-[76px] shrink-0">
                        <p className="text-xs font-bold leading-tight">{variant.short}</p>
                        <p className="mt-0.5 text-[11px] leading-tight text-ink-soft">{variant.tag}</p>
                    </div>
                    <div className="min-w-0 flex-1">{children(variant)}</div>
                </div>
            ))}
        </Card>
    );
}

function Amount({
    variant,
    value,
    size,
    unitSize,
}: {
    variant: NumberVariant;
    value: number | string;
    size: number;
    unitSize: number;
}) {
    return (
        <span className="inline-flex items-baseline gap-0.5 whitespace-nowrap">
            <span style={faceOf(variant, size)}>{formatWon(value)}</span>
            <span className="text-ink-soft" style={unitFace(variant, unitSize)}>
                원
            </span>
        </span>
    );
}

/** 숫자 한 자리마다 같은 폭의 칸에 넣는다 — 폭이 제각각인 글꼴도 세로로 쌓으면 줄이 맞는다 */
function Digits({ text, fixed, em }: { text: string; fixed: boolean; em: number }) {
    if (!fixed) return <>{text}</>;
    return (
        <>
            {[...text].map((char, index) =>
                /\d/.test(char) ? (
                    <span key={index} className="inline-block text-center" style={{ width: `${em}em` }}>
                        {char}
                    </span>
                ) : (
                    <span key={index}>{char}</span>
                ),
            )}
        </>
    );
}

interface Spread {
    spread: WidthSpread | null;
    narrow: string;
    wide: string;
}

interface Need {
    label: string;
    weights: { weight: number; files: number; bytes: number }[];
    /** 굵기가 달라도 같은 파일을 쓰면 한 번만 센 합계 */
    total: { files: number; bytes: number };
}

export default function NumeralLab() {
    const [active, setActive] = useState<readonly VariantId[]>(() => VARIANTS.map((variant) => variant.id));
    const [typed, setTyped] = useState("1234567");
    const [smallSize, setSmallSize] = useState<SmallSize>(12);
    const [fixedCells, setFixedCells] = useState(false);
    const [sentenceSize, setSentenceSize] = useState<SentenceSize>(15);
    const [spreads, setSpreads] = useState<Partial<Record<VariantId, Spread>>>({});
    const [needs, setNeeds] = useState<Need[] | null>(null);
    const [measuring, setMeasuring] = useState(false);
    const probeRef = useRef<HTMLDivElement>(null);

    const shown = VARIANTS.filter((variant) => active.includes(variant.id));

    const toggle = (id: VariantId) =>
        setActive((current) => {
            if (!current.includes(id)) return VARIANTS.map((v) => v.id).filter((v) => v === id || current.includes(v));
            // 마지막 하나는 끌 수 없다 — 비교할 것이 없어진다
            return current.length > 1 ? current.filter((v) => v !== id) : current;
        });

    // 후보마다 0~9 의 폭을 잰다 — 글꼴을 실제로 받은 뒤에 잰다
    useEffect(() => {
        const root = probeRef.current;
        if (!root) return;
        let cancelled = false;
        void (async () => {
            await Promise.all(
                VARIANTS.map(async (variant) => {
                    const probe = root.querySelector<HTMLElement>(`[data-variant="${variant.id}"]`);
                    if (!probe) return;
                    try {
                        await document.fonts.load(
                            `${variant.weight} ${PROBE_SIZE}px ${getComputedStyle(probe).fontFamily}`,
                            DIGITS,
                        );
                    } catch {
                        // 글꼴을 못 받았으면 대체 글꼴로 잰다 — 판정이 달라질 수 있으니 표에 그대로 보인다
                    }
                }),
            );
            await document.fonts.ready;
            if (cancelled) return;
            const next: Partial<Record<VariantId, Spread>> = {};
            for (const variant of VARIANTS) {
                const cells = [...root.querySelectorAll<HTMLElement>(`[data-variant="${variant.id}"] span`)];
                const widths = cells.map((cell) => cell.getBoundingClientRect().width);
                next[variant.id] = {
                    spread: widthSpread(widths),
                    narrow: DIGITS[widths.indexOf(Math.min(...widths))] ?? "?",
                    wide: DIGITS[widths.indexOf(Math.max(...widths))] ?? "?",
                };
            }
            setSpreads(next);
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    /** 같은 문장을 그리는 데 필요한 한글 글꼴 조각을 지금 글꼴과 개구로 세어 본다 */
    const measureFiles = async () => {
        const root = probeRef.current;
        if (!root) return;
        setMeasuring(true);
        try {
            const rules = readFaceRules();
            const text = SENTENCES.join(" ");
            const targets = [
                { variantId: "now", label: "지금 (Noto Sans KR)", weights: NOTO_WEIGHTS },
                { variantId: "gaegu", label: "개구", weights: GAEGU_WEIGHTS },
            ] as const;
            const result: Need[] = [];
            for (const target of targets) {
                const probe = root.querySelector<HTMLElement>(`[data-variant="${target.variantId}"]`);
                const family = probe ? firstFamily(getComputedStyle(probe).fontFamily) : "";
                const weights: Need["weights"] = [];
                const everyUrl = new Set<string>();
                for (const weight of target.weights) {
                    const faces = neededFaces(rules, family, weight, text);
                    const urls = [...new Set(faces.flatMap((face) => face.urls.slice(0, 1)))];
                    for (const url of urls) everyUrl.add(url);
                    const bytes = (await Promise.all(urls.map((url) => sizeOfFile(url)))).reduce((a, b) => a + b, 0);
                    weights.push({ weight, files: urls.length, bytes });
                }
                const totalBytes = (await Promise.all([...everyUrl].map((url) => sizeOfFile(url)))).reduce(
                    (a, b) => a + b,
                    0,
                );
                result.push({ label: target.label, weights, total: { files: everyUrl.size, bytes: totalBytes } });
            }
            setNeeds(result);
        } finally {
            setMeasuring(false);
        }
    };

    const gaegu = findVariant("gaegu");
    const now = findVariant("now");
    const typedValue = typed === "" ? 0 : Number(typed);

    return (
        <PageShell className={cn("space-y-8", LAB_FONT_VARIABLES)}>
            <PageHeader
                title="시험: 금액·숫자 글꼴"
                description="같은 숫자를 지금의 고딕과 손글씨 후보로 나란히 봐요. 앱 화면은 바뀌지 않아요."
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
                title="비교할 글꼴"
                description="눌러서 켜고 끌 수 있어요(하나는 남겨 두세요). 감자꽃·푸어스토리·패트릭 핸드는 숫자만 바꾸고 한글은 개구예요."
            >
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="비교할 글꼴">
                    {VARIANTS.map((variant) => (
                        <Chip
                            key={variant.id}
                            selected={active.includes(variant.id)}
                            onClick={() => toggle(variant.id)}
                        >
                            {variant.short}
                        </Chip>
                    ))}
                </div>
            </Section>

            <Section
                title="직접 써 보기"
                description="적은 숫자를 모든 글꼴로 보여 줘요. 어디에도 저장하거나 보내지 않아요."
            >
                <Input
                    label="숫자"
                    value={typed}
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="예: 1234567"
                    onChange={(event) => setTyped(event.target.value.replace(/\D/g, "").slice(0, 12))}
                />
                <Compare variants={shown}>
                    {(variant) => <Amount variant={variant} value={typedValue} size={30} unitSize={14} />}
                </Compare>
            </Section>

            <Section title="0부터 9까지" description="크게 보면 숫자마다 생김새가 보여요.">
                <Compare variants={shown}>
                    {(variant) => (
                        <div className="space-y-1">
                            <p style={faceOf(variant, 32, { letterSpacing: "0.04em" })}>{DIGITS}</p>
                            <p className="text-ink-soft" style={faceOf(variant, 20, { letterSpacing: "0.08em" })}>
                                , . % + - × /
                            </p>
                        </div>
                    )}
                </Compare>
            </Section>

            <Section
                title="헷갈리기 쉬운 짝"
                description="손글씨에서 모양이 닮는 숫자예요. 두 숫자가 또렷이 달라 보이는지 봐 주세요."
            >
                <Compare variants={shown}>
                    {(variant) => (
                        <div className="grid grid-cols-3 gap-x-2 gap-y-1.5">
                            {CONFUSING_PAIRS.map(([a, b]) => (
                                <p key={`${a}${b}`} className="whitespace-nowrap" style={faceOf(variant, 26)}>
                                    {a}
                                    <span className="mx-0.5 text-ink-soft" style={{ fontSize: 14, fontWeight: 400 }}>
                                        ·
                                    </span>
                                    {b}
                                </p>
                            ))}
                        </div>
                    )}
                </Compare>
            </Section>

            <Section
                title="금액의 크기별"
                description="큰 금액, 목록의 금액, 작은 금액이에요. 단위(원)는 같은 글꼴의 한글이에요."
            >
                <Compare variants={shown}>
                    {(variant) => (
                        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                            <Amount variant={variant} value={1234567} size={30} unitSize={14} />
                            <Amount variant={variant} value={58000} size={18} unitSize={12} />
                            <Amount variant={variant} value={9800} size={14} unitSize={11} />
                        </div>
                    )}
                </Compare>
            </Section>

            <Section
                title="작은 글씨"
                description="날짜·금액·개수가 작게 들어가는 줄이에요. 크기를 바꿔 가며 읽어 보세요."
            >
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="작은 글씨 크기">
                    {SMALL_SIZES.map((size) => (
                        <Chip key={size} selected={size === smallSize} onClick={() => setSmallSize(size)}>
                            {size}px
                        </Chip>
                    ))}
                </div>
                <Compare variants={shown}>
                    {(variant) => (
                        <div style={faceOf(variant, smallSize, { fontWeight: variant.weight === 700 ? 500 : 400 })}>
                            <p>2026.12.09 · 14:30 · 12,000원</p>
                            <p>3종 중 2개 · 98% · +3,200원 · ×12</p>
                        </div>
                    )}
                </Compare>
            </Section>

            <Section
                title="바코드 번호"
                description="열세 자리가 이어진 긴 숫자예요. 자릿수를 세어 볼 수 있는지 봐 주세요."
            >
                <Compare variants={shown}>
                    {(variant) => (
                        <div className="space-y-0.5">
                            {BARCODES.map((code) => (
                                <p
                                    key={code}
                                    className="whitespace-nowrap"
                                    style={faceOf(variant, 15, { letterSpacing: "0.06em" })}
                                >
                                    {code}
                                </p>
                            ))}
                        </div>
                    )}
                </Compare>
            </Section>

            <Section title="개수와 통계 칸" description="작은 딱지(11px)와 홈의 통계 숫자(22px)예요.">
                <Compare variants={shown}>
                    {(variant) => (
                        <div className="flex items-center gap-2">
                            {["×12", "99+", "3/12"].map((text) => (
                                <span
                                    key={text}
                                    className="sticker rounded-full bg-paper px-2.5 py-0.5"
                                    style={faceOf(variant, 11)}
                                >
                                    {text}
                                </span>
                            ))}
                            <span className="ml-auto whitespace-nowrap">
                                <span style={faceOf(variant, 22)}>59</span>
                                <span className="text-ink-soft" style={unitFace(variant, 12)}>
                                    개
                                </span>
                            </span>
                        </div>
                    )}
                </Compare>
            </Section>

            <Section
                title="세로로 쌓은 금액"
                description="오른쪽 끝을 맞춰 쌓았어요. 쉼표와 자릿수가 위아래로 가지런한지 봐 주세요."
            >
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="쌓는 방식">
                    <Chip selected={!fixedCells} onClick={() => setFixedCells(false)}>
                        글꼴 그대로
                    </Chip>
                    <Chip selected={fixedCells} onClick={() => setFixedCells(true)}>
                        자릿수 칸 맞추기
                    </Chip>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    {shown.map((variant) => {
                        const em = cellEm(spreads[variant.id]?.spread, PROBE_SIZE);
                        return (
                            <Card key={variant.id} padding="sm" className="space-y-1.5">
                                <p className="text-[11px] font-bold text-ink-soft">{variant.short}</p>
                                <div className="space-y-0.5 text-right">
                                    {STACKED_AMOUNTS.map((value) => (
                                        <p key={value} className="whitespace-nowrap">
                                            <span style={faceOf(variant, 18)}>
                                                <Digits text={formatWon(value)} fixed={fixedCells} em={em} />
                                            </span>
                                            <span className="text-ink-soft" style={unitFace(variant, 11)}>
                                                원
                                            </span>
                                        </p>
                                    ))}
                                </div>
                            </Card>
                        );
                    })}
                </div>
                <Text size="xs" tone="muted">
                    ‘자릿수 칸 맞추기’는 숫자 한 자리를 같은 폭의 칸에 넣는 방법이에요. 폭이 제각각인 손글씨도 줄이
                    맞지만, 숫자 사이가 조금 벌어져요.
                </Text>
            </Section>

            <Section
                title="숫자 폭 재기"
                description={`0~9를 같은 크기(${PROBE_SIZE}px)로 그려 폭을 쟀어요. 폭이 거의 같아야 쌓은 금액의 줄이 맞아요.`}
            >
                <Card padding="sm">
                    <div className="grid grid-cols-[auto_1fr_1fr_auto] items-baseline gap-x-3 gap-y-2">
                        {["글꼴", "가장 좁은 숫자", "가장 넓은 숫자", "줄"].map((head) => (
                            <Text key={head} size="xs" tone="muted" weight="bold" as="span">
                                {head}
                            </Text>
                        ))}
                        {VARIANTS.map((variant) => {
                            const entry = spreads[variant.id];
                            const even = entry ? isEvenWidth(entry.spread) : null;
                            return (
                                <Fragment key={variant.id}>
                                    <Text size="xs" weight="bold" as="span">
                                        {variant.short}
                                    </Text>
                                    <Text size="xs" tone="muted" as="span">
                                        {entry?.spread ? `${entry.narrow} · ${Math.round(entry.spread.min)}px` : "…"}
                                    </Text>
                                    <Text size="xs" tone="muted" as="span">
                                        {entry?.spread
                                            ? `${entry.wide} · ${Math.round(entry.spread.max)}px (차이 ${entry.spread.spreadPercent}%)`
                                            : "…"}
                                    </Text>
                                    <Text size="xs" weight="bold" as="span">
                                        {even === null ? "…" : even ? "맞음" : "들쭉날쭉"}
                                    </Text>
                                </Fragment>
                            );
                        })}
                    </div>
                </Card>
            </Section>

            <Section
                title="문장 속에서 (참고)"
                description="본문까지 손글씨로 통일하면 어떻게 보이는지, 한글 글꼴을 얼마나 받아야 하는지 봐요. 지금 앱의 본문은 Noto Sans KR, 제목은 개구예요."
            >
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="문장 글자 크기">
                    {SENTENCE_SIZES.map((size) => (
                        <Chip key={size} selected={size === sentenceSize} onClick={() => setSentenceSize(size)}>
                            {size}px
                        </Chip>
                    ))}
                </div>
                <Card padding="sm" className="space-y-3">
                    {[
                        { id: "now", label: "지금 — 본문 글꼴", style: faceOf(now, sentenceSize, { fontWeight: 400 }) },
                        {
                            id: "gaegu-400",
                            label: "개구 — 보통",
                            style: faceOf(gaegu, sentenceSize, { fontWeight: 400 }),
                        },
                        { id: "gaegu-700", label: "개구 — 굵게", style: faceOf(gaegu, sentenceSize) },
                    ].map((row) => (
                        <div key={row.id} className="space-y-1">
                            <Text size="xs" tone="muted" weight="bold">
                                {row.label}
                            </Text>
                            <div style={row.style} className="space-y-0.5">
                                {SENTENCES.slice(0, 4).map((line) => (
                                    <p key={line}>{line}</p>
                                ))}
                            </div>
                        </div>
                    ))}
                </Card>
                <Card padding="sm" className="space-y-2">
                    <Text size="sm" weight="bold">
                        위 문장을 그리는 데 받는 한글 글꼴
                    </Text>
                    <Text size="xs" tone="muted">
                        한글 글꼴은 글자 범위별로 잘려 있어서, 쓰인 글자가 걸친 조각만 받아요. 굵기마다 따로 받아요.
                    </Text>
                    <Button variant="secondary" size="sm" onClick={() => void measureFiles()} isLoading={measuring}>
                        필요한 조각 재기
                    </Button>
                    {needs && (
                        <div className="space-y-2">
                            {needs.map((need) => (
                                <div key={need.label} className="space-y-0.5">
                                    <Text size="xs" weight="bold">
                                        {need.label} — 합계 {need.total.files}개, {formatKb(need.total.bytes)}
                                    </Text>
                                    {need.weights.map((item) => (
                                        <Text key={item.weight} size="xs" tone="muted">
                                            굵기 {item.weight}: {item.files}개, {formatKb(item.bytes)}
                                        </Text>
                                    ))}
                                </div>
                            ))}
                            <Text size="xs" tone="muted">
                                굵기가 달라도 같은 파일을 쓰면 한 번만 받아요. 그리고 화면에서 실제로 쓰는 굵기의 조각만
                                받아요(보통 보통·굵게 두 가지).
                            </Text>
                        </div>
                    )}
                </Card>
            </Section>

            {/* 폭 재기용 — 보이지 않게 두고 숫자마다 폭을 잰다 */}
            <div ref={probeRef} aria-hidden="true" className="pointer-events-none fixed -left-[9999px] top-0 opacity-0">
                {VARIANTS.map((variant) => (
                    <div key={variant.id} data-variant={variant.id} style={faceOf(variant, PROBE_SIZE)}>
                        {[...DIGITS].map((digit) => (
                            <span key={digit} className="inline-block">
                                {digit}
                            </span>
                        ))}
                    </div>
                ))}
            </div>
        </PageShell>
    );
}
