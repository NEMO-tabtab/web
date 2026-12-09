"use client";

import { useMemo, useState } from "react";

import { Card, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";

import { showRatio } from "./contrast";
import {
    PALETTES,
    TOKENS,
    TOKEN_INFO,
    evaluate,
    failures,
    findPalette,
    type PairResult,
    type PaletteId,
} from "./palettes";
import { SampleScreen } from "./SampleScreen";
import { OVERRIDE_CSS } from "./scopeCss";

const CHECKS = [
    "‘제안’의 흰색과 먹색이 순수한 흰색·검정보다 부드러워 보이는지, 너무 누렇거나 흐리지 않은지",
    "중간색(중간 면·강한 선·중간 글자)이 들어간 자리가 구분되고 어울리는지",
    "작은 보조 글자가 지금보다 읽기 쉬운지(밝은 곳에서도)",
    "아래 글자 대비 표에서 ‘미달’이 없는지",
];

const VIEWS = [
    { id: "flip", label: "한 장씩 넘겨 보기" },
    { id: "stack", label: "모아 보기" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

function ResultCell({ result }: { result: PairResult }) {
    if (result.pass === null || !result.fg || !result.bg || result.ratio === null) {
        return (
            <div className="flex items-center justify-center rounded-nemo border border-line px-1.5 py-1 text-[11px] text-ink-soft">
                없음
            </div>
        );
    }
    const decorative = result.spec.decorative;
    return (
        <div className="flex items-center gap-1.5 rounded-nemo border border-line px-1.5 py-1">
            <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-xs font-bold"
                style={{ color: result.fg, background: result.bg, border: "1px solid rgba(128,128,128,.45)" }}
            >
                가
            </span>
            <span className="min-w-0 text-[11px] leading-tight">
                <span className="block font-sans font-bold tabular-nums">{showRatio(result.ratio)}</span>
                <span
                    className={result.pass ? "text-ink-soft" : decorative ? "text-ink-soft" : "font-bold text-danger"}
                >
                    {result.pass ? "통과" : decorative ? "장식" : "미달"}
                </span>
            </span>
        </div>
    );
}

function ContrastTable({ results }: { results: Record<PaletteId, PairResult[]> }) {
    return (
        <Card padding="none" className="divide-y divide-line overflow-hidden">
            <div className="grid grid-cols-3 gap-2 px-3 py-2">
                {PALETTES.map((palette) => (
                    <div key={palette.id} className="space-y-0.5">
                        <p className="text-xs font-bold">{palette.label.replace(/ \(.*\)/, "")}</p>
                        <p
                            className={
                                failures(results[palette.id]).length > 0
                                    ? "text-[11px] font-bold text-danger"
                                    : "text-[11px] text-ink-soft"
                            }
                        >
                            미달 {failures(results[palette.id]).length}개
                        </p>
                    </div>
                ))}
            </div>
            {PALETTES[0] &&
                results[PALETTES[0].id].map((first, index) => (
                    <div key={first.spec.id} className="space-y-1.5 px-3 py-2.5">
                        <div className="flex items-baseline justify-between gap-3">
                            <p className="min-w-0 text-xs font-bold">{first.spec.label}</p>
                            <p className="shrink-0 text-[11px] text-ink-soft">기준 {first.spec.need}:1</p>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            {PALETTES.map((palette) => {
                                const result = results[palette.id][index];
                                return result ? <ResultCell key={palette.id} result={result} /> : null;
                            })}
                        </div>
                    </div>
                ))}
        </Card>
    );
}

function TokenTable() {
    return (
        <Card padding="none" className="divide-y divide-line overflow-hidden">
            {TOKENS.map((token) => {
                const info = TOKEN_INFO[token];
                return (
                    <div key={token} className="space-y-1.5 px-3 py-2.5">
                        <div className="flex items-baseline justify-between gap-3">
                            <p className="text-xs font-bold">
                                {info.label}
                                {info.added && <span className="ml-1 font-normal text-ink-soft">· 새 색</span>}
                            </p>
                            <p className="min-w-0 truncate text-[11px] text-ink-soft">{info.use}</p>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            {PALETTES.map((palette) => {
                                const value = palette.colors[token];
                                return (
                                    <div key={palette.id} className="flex items-center gap-1.5">
                                        <span
                                            aria-hidden="true"
                                            className="h-5 w-5 shrink-0 rounded-sm"
                                            style={{
                                                background: value ?? "transparent",
                                                border: "1px solid rgba(128,128,128,.55)",
                                            }}
                                        />
                                        <span className="font-mono text-[11px] text-ink-soft">{value ?? "없음"}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </Card>
    );
}

export default function ColorLab() {
    const [view, setView] = useState<ViewId>("flip");
    const [selected, setSelected] = useState<PaletteId>("now");
    const results = useMemo(
        () =>
            Object.fromEntries(PALETTES.map((palette) => [palette.id, evaluate(palette)])) as Record<
                PaletteId,
                PairResult[]
            >,
        [],
    );
    const current = findPalette(selected);

    return (
        <PageShell className="space-y-8">
            <style>{OVERRIDE_CSS}</style>
            <PageHeader
                title="시험: 색 후보와 글자 대비"
                description="지금의 색과 제안 두 가지를 같은 샘플 화면에 입혀 나란히 봐요. 앱 화면은 바뀌지 않아요."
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
                title="샘플 화면"
                description="앱의 부품을 그대로 쓰고 색만 바꿨어요. 작은 글자와 눌러야 하는 것을 특히 봐 주세요."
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
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="색 후보">
                            {PALETTES.map((palette) => (
                                <Chip
                                    key={palette.id}
                                    selected={palette.id === selected}
                                    onClick={() => setSelected(palette.id)}
                                >
                                    {palette.label}
                                </Chip>
                            ))}
                        </div>
                        <Text size="xs" tone="muted">
                            {current.note}
                        </Text>
                        <SampleScreen palette={current} />
                    </>
                ) : (
                    <div className="grid gap-5 lg:grid-cols-3">
                        {PALETTES.map((palette) => (
                            <div key={palette.id} className="space-y-1.5">
                                <Text size="sm" weight="bold">
                                    {palette.label}
                                </Text>
                                <Text size="xs" tone="muted">
                                    {palette.note}
                                </Text>
                                <SampleScreen palette={palette} />
                            </div>
                        ))}
                    </div>
                )}
            </Section>

            <Section
                title="글자 대비 표"
                description="글자색과 바탕색의 밝기 차이(WCAG 대비 비율)예요. 본문 글자는 4.5:1, 큰 글자와 눌러야 하는 부품의 테두리는 3:1 이상이 좋아요."
            >
                <ContrastTable results={results} />
                <Text size="xs" tone="muted">
                    ‘장식’은 구분선처럼 읽거나 눌러야 하는 것이 아니라 기준을 적용하지 않고 값만 보여 줘요. ‘없음’은 그
                    후보에 없는 새 중간색이 필요한 짝이에요.
                </Text>
            </Section>

            <Section title="색 이름과 값" description="후보마다 어떤 색을 쓰는지예요. ‘새 색’이 더하려는 중간색이에요.">
                <TokenTable />
            </Section>
        </PageShell>
    );
}
