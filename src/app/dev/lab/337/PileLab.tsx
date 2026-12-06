"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { Badge, Button, Card, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";

import type { PileStats } from "./engine";
import { TIERS, type Quality } from "./tiers";

// three 는 무거우므로 이 화면에서만, 열린 뒤에 내려받는다
const PileViewer = dynamic(() => import("./PileViewer"), { ssr: false });

const MAX_COUNT = 150;
const QUICK_COUNTS = [1, 5, 20, 60, 150] as const;
const DESIGN_CHOICES = [
    { id: 1, label: "같은 물건만" },
    { id: 4, label: "4종" },
    { id: 12, label: "12종" },
] as const;

const QUALITIES: readonly { id: Quality; label: string }[] = [
    { id: "light", label: `${TIERS.light.label} (S10급)` },
    { id: "rich", label: `${TIERS.rich.label} (무거움)` },
];

const CHECKS = [
    "쏟아져 쌓이는 모습과 더미의 모양이 자연스러운지",
    "S10급 휴대폰에서 150개를 돌릴 때 끊기지 않는지(아래 ‘초당 그림 수’가 30을 넘는지, ‘해상도 배율’이 많이 내려가지 않는지)",
    "물건 모양 그대로 오린 키링으로 읽히는지, 앞면 그림을 알아볼 수 있는지",
    "쌓는 데 걸리는 시간(계산)이 참을 만한지. ‘가볍게’와 ‘예쁘게’의 모양 차이가 받아들일 만한지",
    "오래 돌려도 기기가 뜨거워지지 않는지",
];

const PHASE_TEXT: Record<PileStats["phase"], string> = {
    preparing: "키링을 만드는 중…",
    computing: "쏟아 쌓는 중…",
    playing: "",
    ready: "",
    error: "",
};

export default function PileLab() {
    const [draft, setDraft] = useState(20);
    const [count, setCount] = useState(20);
    const [designs, setDesigns] = useState<number>(4);
    const [runId, setRunId] = useState(1);
    const [autoRotate, setAutoRotate] = useState(false);
    const [quality, setQuality] = useState<Quality>("light");
    const [stats, setStats] = useState<PileStats | null>(null);

    // 슬라이더를 끌 때마다 다시 쌓지 않도록, 멈춘 뒤에 반영한다
    useEffect(() => {
        const timer = setTimeout(() => setCount(draft), 350);
        return () => clearTimeout(timer);
    }, [draft]);

    const busy = stats === null || stats.phase === "preparing" || stats.phase === "computing";
    const status = stats ? PHASE_TEXT[stats.phase] : "3D 그림을 불러오는 중…";

    return (
        <PageShell className="space-y-8">
            <PageHeader
                title="시험: 중복 키링 더미"
                description="같은 물건을 여러 개 모으면 숫자(‘×3’) 대신 아크릴 키링이 쌓여 더미가 되고, 손가락으로 돌려 볼 수 있게 하려는 실험이에요."
                backHref="/dev/lab"
            />

            <Section title="지금과 바꾼 모습" description="그림과 개수는 예시예요. 내 기록은 읽지 않아요.">
                <div className="space-y-2">
                    <Badge variant="neutral">지금</Badge>
                    <div className="sticker flex items-center gap-3 rounded-nemo bg-paper p-4">
                        <span className="rounded-full border border-line bg-cream px-2.5 py-0.5 text-[12px] font-bold">
                            하치와레 <span className="font-sans tabular-nums">×{Math.max(2, draft)}</span>
                        </span>
                        <Text size="xs" tone="muted">
                            중복은 숫자로만 보여요.
                        </Text>
                    </div>
                </div>

                <div className="space-y-2">
                    <Badge variant="ink">바꾸면</Badge>
                    <div className="sticker relative aspect-[4/5] w-full overflow-hidden rounded-nemo bg-cream">
                        <PileViewer
                            count={count}
                            designs={designs}
                            runId={runId}
                            autoRotate={autoRotate}
                            quality={quality}
                            onStats={setStats}
                        />
                        {(busy || stats?.phase === "error") && (
                            <div
                                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-cream/70 text-center"
                                aria-live="polite"
                            >
                                <p className="font-display text-lg">
                                    {stats?.phase === "error" ? "그리지 못했어요" : status}
                                </p>
                                {stats?.phase === "computing" && (
                                    <p className="font-sans text-[13px] font-bold tabular-nums text-ink-soft">
                                        {Math.round(stats.progress * 100)}%
                                    </p>
                                )}
                                {stats?.phase === "error" && stats.message && (
                                    <p className="break-keep px-6 text-xs text-ink-soft">{stats.message}</p>
                                )}
                            </div>
                        )}
                    </div>
                    <Text size="xs" tone="muted">
                        중복 {count}개 → 키링 {count}개. 끌어서 돌리고, 두 손가락으로 모으거나 벌려 확대해요.
                    </Text>
                </div>
            </Section>

            <Section title="조건 바꿔 보기" description="바꾸면 위의 더미가 다시 쌓여요.">
                <Card padding="sm" className="space-y-4">
                    <div className="space-y-2">
                        <div className="flex items-baseline justify-between">
                            <label htmlFor="pile-count" className="text-xs font-bold text-ink-soft">
                                중복 개수
                            </label>
                            <span className="font-sans text-lg font-bold tabular-nums">{draft}개</span>
                        </div>
                        <input
                            id="pile-count"
                            type="range"
                            min={1}
                            max={MAX_COUNT}
                            step={1}
                            value={draft}
                            onChange={(event) => setDraft(Number(event.target.value))}
                            className="w-full accent-ink"
                        />
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="개수 빠르게 고르기">
                            {QUICK_COUNTS.map((quick) => (
                                <Chip
                                    key={quick}
                                    selected={draft === quick}
                                    aria-pressed={draft === quick}
                                    onClick={() => {
                                        setDraft(quick);
                                        setCount(quick);
                                    }}
                                >
                                    {quick}개
                                </Chip>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Text size="xs" tone="muted" weight="bold">
                            화질
                        </Text>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="화질">
                            {QUALITIES.map((choice) => (
                                <Chip
                                    key={choice.id}
                                    selected={quality === choice.id}
                                    aria-pressed={quality === choice.id}
                                    onClick={() => {
                                        setStats(null);
                                        setQuality(choice.id);
                                    }}
                                >
                                    {choice.label}
                                </Chip>
                            ))}
                        </div>
                        <Text size="xs" tone="muted">
                            ‘가볍게’는 2019년 휴대폰(갤럭시 S10)에서도 돌아가도록 줄인 방식이고, ‘예쁘게’는 지금까지의
                            무거운 방식이에요.
                        </Text>
                    </div>

                    <div className="space-y-1.5">
                        <Text size="xs" tone="muted" weight="bold">
                            물건 종류 수
                        </Text>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="물건 종류 수">
                            {DESIGN_CHOICES.map((choice) => (
                                <Chip
                                    key={choice.id}
                                    selected={designs === choice.id}
                                    aria-pressed={designs === choice.id}
                                    onClick={() => setDesigns(choice.id)}
                                >
                                    {choice.label}
                                </Chip>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" size="sm" onClick={() => setRunId((id) => id + 1)} disabled={busy}>
                            다시 쏟기
                        </Button>
                        <Chip
                            selected={autoRotate}
                            aria-pressed={autoRotate}
                            onClick={() => setAutoRotate((on) => !on)}
                        >
                            자동으로 돌리기
                        </Chip>
                    </div>
                </Card>
            </Section>

            <Section
                title="속도와 크기"
                description="휴대폰에서 이 숫자를 함께 봐 주세요. ‘그리라고 시키는 시간’이 짧은데 ‘초당 그림 수’가 낮으면 그래픽 칩 쪽이 느린 것이에요."
            >
                <Card padding="sm">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                        <Stat
                            label="쌓는 데 걸린 시간"
                            value={stats?.computeMs != null ? `${stats.computeMs}ms` : "—"}
                        />
                        <Stat label="초당 그림 수" value={stats?.fps != null ? `${stats.fps}` : "—"} />
                        <Stat label="그리는 삼각형" value={stats ? stats.triangles.toLocaleString("ko-KR") : "—"} />
                        <Stat label="그리기 횟수" value={stats ? `${stats.calls}` : "—"} />
                        <Stat label="해상도 배율" value={stats ? `${stats.pixelRatio}배` : "—"} />
                        <Stat
                            label="한 장 그리라고 시키는 시간"
                            value={stats?.cpuMs != null ? `${stats.cpuMs}ms` : "—"}
                        />
                        <Stat label="화질" value={TIERS[quality].label} />
                    </dl>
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

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="text-xs font-bold text-ink-soft">{label}</dt>
            <dd className="font-sans text-base font-bold tabular-nums">{value}</dd>
        </div>
    );
}
