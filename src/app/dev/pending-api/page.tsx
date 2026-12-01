import type { Metadata } from "next";

import { Badge, Card, PageHeader, PageShell, Section, Text } from "@/components/common";
import { DevGate } from "@/components/dev/DevGate";

import { ApprovalPreview } from "./ApprovalPreview";
import {
    CHECKED_AT,
    COMMON_STEPS,
    ENDPOINT_STATES,
    ORDER,
    PENDING_FEATURES,
    STATUSES,
    type PendingFeature,
    type PendingStatus,
} from "./features";

export const metadata: Metadata = {
    title: "연결 안 된 기능 — NEMO",
    robots: { index: false, follow: false },
};

const ISSUE_BASE = "https://github.com/NEMO-tabtab/web/issues";
const linkClassName =
    "font-bold underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * 아직 서버에 연결하지 않은 기능과 진행 방법(#314).
 * 읽기만 하는 화면이라 API 연결 확인(`/dev/api-live`)과 같은 문(DevGate)으로 연다.
 */
export default function PendingApiPage() {
    return (
        <DevGate>
            <PageShell className="space-y-8">
                <PageHeader
                    title="연결 안 된 기능"
                    description={`서버에 아직 붙이지 않은 것과 진행 방법이에요. ${CHECKED_AT} 기준.`}
                    backHref="/dev/api-live"
                />

                <Section title="권하는 순서">
                    <Card padding="sm">
                        <ol className="list-decimal space-y-2 pl-5">
                            {ORDER.map((step) => (
                                <li key={step.title}>
                                    <Text size="sm" weight="bold">
                                        {step.title}
                                    </Text>
                                    <Text size="xs" tone="muted">
                                        {step.why}
                                    </Text>
                                </li>
                            ))}
                        </ol>
                    </Card>
                </Section>

                <Section title="붙일 때마다 밟는 순서">
                    <Card padding="sm">
                        <ol className="list-decimal space-y-1.5 pl-5">
                            {COMMON_STEPS.map((step) => (
                                <li key={step} className="break-keep text-sm">
                                    {step}
                                </li>
                            ))}
                        </ol>
                    </Card>
                </Section>

                {(Object.keys(STATUSES) as PendingStatus[]).map((status) => (
                    <Section key={status} title={STATUSES[status].title} description={STATUSES[status].description}>
                        <ul className="space-y-3">
                            {PENDING_FEATURES.filter((feature) => feature.status === status).map((feature) => (
                                <li key={feature.id}>
                                    <FeatureCard feature={feature} />
                                </li>
                            ))}
                        </ul>
                    </Section>
                ))}
            </PageShell>
        </DevGate>
    );
}

function FeatureCard({ feature }: { feature: PendingFeature }) {
    return (
        <Card padding="sm" className="space-y-3">
            <div className="space-y-1">
                <h3 className="break-keep text-sm font-bold">{feature.title}</h3>
                <p className="break-keep text-[13px] text-ink-soft">{feature.now}</p>
            </div>

            <ul className="space-y-1">
                {feature.endpoints.map((endpoint) => (
                    <li key={`${endpoint.method} ${endpoint.path}`} className="flex items-start justify-between gap-2">
                        <code className="min-w-0 break-all font-mono text-xs text-ink">
                            {endpoint.method} {endpoint.path}
                        </code>
                        <Badge
                            size="sm"
                            variant={endpoint.state === "missing" ? "danger" : "neutral"}
                            className="shrink-0"
                        >
                            {ENDPOINT_STATES[endpoint.state]}
                        </Badge>
                    </li>
                ))}
            </ul>

            <ol className="space-y-1.5">
                {feature.steps.map((step, index) => (
                    <li key={step.text} className="flex items-start gap-2">
                        <span className="w-4 shrink-0 text-xs font-bold tabular-nums text-ink-soft">{index + 1}</span>
                        <Badge size="sm" className="shrink-0">
                            {step.who}
                        </Badge>
                        <span className="min-w-0 break-keep text-[13px]">{step.text}</span>
                    </li>
                ))}
            </ol>

            {feature.preview === "approval" && <ApprovalPreview />}

            <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {feature.issues.map((issue) => (
                    <a
                        key={issue}
                        href={`${ISSUE_BASE}/${issue}`}
                        target="_blank"
                        rel="noreferrer"
                        className={linkClassName}
                    >
                        #{issue}
                        <span className="sr-only"> (새 창에서 열림)</span>
                    </a>
                ))}
                {feature.link && (
                    <a href={feature.link.href} target="_blank" rel="noreferrer" className={linkClassName}>
                        {feature.link.label}
                        <span className="sr-only"> (새 창에서 열림)</span>
                    </a>
                )}
            </p>
        </Card>
    );
}
