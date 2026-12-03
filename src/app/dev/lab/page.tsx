import type { Metadata } from "next";

import { Badge, Card, PageHeader, PageShell, Section, Text } from "@/components/common";
import { DevGate } from "@/components/dev/DevGate";

import { EXPERIMENTS, FLOW, STATUSES, STATUS_ORDER, labPath, type Experiment } from "./experiments";

export const metadata: Metadata = {
    title: "실험 목록 — NEMO",
    robots: { index: false, follow: false },
};

const ISSUE_BASE = "https://github.com/NEMO-tabtab/web";
const linkClassName =
    "font-bold underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * 실험으로 정한 기능과 시험 화면의 목록(#320). 규칙은 docs/experiments.md.
 * 목록 자체는 읽기만 해서 API 연결 확인(`/dev/api-live`)과 같은 문(DevGate)으로 연다.
 * 데이터를 바꾸는 시험 화면은 각자의 주소에서 환경변수로만 열린다 — 이 목록은 길을 알려 줄 뿐이다.
 */
export default function LabPage() {
    return (
        <DevGate>
            <PageShell className="space-y-8">
                <PageHeader
                    title="실험 목록"
                    description="실험으로 정한 기능은 여기서 먼저 확인하고 앱 화면에 붙여요."
                    backHref="/dev/api-live"
                />

                <Section title="진행 순서">
                    <Card padding="sm">
                        <ol className="list-decimal space-y-2 pl-5">
                            {FLOW.map((step) => (
                                <li key={step.title}>
                                    <Text size="sm" weight="bold">
                                        {step.title}
                                    </Text>
                                    <Text size="xs" tone="muted">
                                        {step.detail}
                                    </Text>
                                </li>
                            ))}
                        </ol>
                    </Card>
                </Section>

                {EXPERIMENTS.length === 0 ? (
                    <Card padding="sm" className="space-y-1">
                        <Text size="sm" weight="bold">
                            아직 실험이 없어요
                        </Text>
                        <Text size="xs" tone="muted">
                            첫 실험을 시작하는 PR에서 목록 파일(experiments.ts)에 한 줄을 더해요.
                        </Text>
                    </Card>
                ) : (
                    STATUS_ORDER.map((status) => {
                        const items = EXPERIMENTS.filter((experiment) => experiment.status === status);
                        if (items.length === 0) return null;
                        return (
                            <Section
                                key={status}
                                title={STATUSES[status].title}
                                description={STATUSES[status].description}
                            >
                                <ul className="space-y-3">
                                    {items.map((experiment) => (
                                        <li key={experiment.issue}>
                                            <ExperimentCard experiment={experiment} />
                                        </li>
                                    ))}
                                </ul>
                            </Section>
                        );
                    })
                )}
            </PageShell>
        </DevGate>
    );
}

function ExperimentCard({ experiment }: { experiment: Experiment }) {
    const path = labPath(experiment);
    return (
        <Card padding="sm" className="space-y-3">
            <div className="space-y-1">
                <h3 className="break-keep text-sm font-bold">{experiment.title}</h3>
                <p className="break-keep text-[13px] text-ink-soft">{experiment.now}</p>
            </div>

            {experiment.writes && (
                <Badge size="sm" variant="danger">
                    데이터를 바꾸거나 밖으로 보내요 — 미리보기에서만 열려요
                </Badge>
            )}

            {experiment.checks.length > 0 && (
                <ul className="list-disc space-y-1 pl-5">
                    {experiment.checks.map((check) => (
                        <li key={check} className="break-keep text-[13px]">
                            {check}
                        </li>
                    ))}
                </ul>
            )}

            <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                <a
                    href={`${ISSUE_BASE}/issues/${experiment.issue}`}
                    target="_blank"
                    rel="noreferrer"
                    className={linkClassName}
                >
                    #{experiment.issue}
                    <span className="sr-only"> (새 창에서 열림)</span>
                </a>
                {experiment.pr !== undefined && (
                    <a
                        href={`${ISSUE_BASE}/pull/${experiment.pr}`}
                        target="_blank"
                        rel="noreferrer"
                        className={linkClassName}
                    >
                        PR #{experiment.pr}
                        <span className="sr-only"> (새 창에서 열림)</span>
                    </a>
                )}
                {path && (
                    <a href={path} className={linkClassName}>
                        시험 화면 열기
                    </a>
                )}
            </p>
        </Card>
    );
}
