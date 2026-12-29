"use client";

import { useCallback, useEffect, useState } from "react";

import { Card, PageHeader, PageShell, Section, Text } from "@/components/common";
import { cn } from "@/lib/cn";

import { MockApp, type RunMode } from "./MockApp";
import {
    EMPTY_SEEN,
    INTRO_CARDS,
    TUTORIAL_STEPS,
    TUTORIAL_VERSION,
    changedSince,
    pendingSteps,
    seenUpTo,
    type SeenState,
} from "./steps";
import {
    EMPTY_RECORD,
    HINT_STYLES,
    clearRecord,
    readRecord,
    writeRecord,
    type HintStyle,
    type LabRecord,
} from "./storage";

const CHECKS = [
    "처음 열었을 때 소개 세 장이 짧게 느껴지는지, 건너뛰기가 바로 보이는지",
    "빠른 등록에서 안내가 그 기능을 처음 쓰는 순간에만 한 번 나오고, 직접 해 보면 저절로 사라지는지",
    "말풍선과 아래 카드 가운데 어느 쪽이 덜 거슬리고 더 잘 읽히는지(위의 '안내 모양'으로 바꿔 봐요)",
    "견본 사진으로 연습하기(다섯 단계)가 실제 앱에 있을 만한지, 너무 길지 않은지",
    "'판 1을 본 사람'으로 시작하면 바뀐 안내(나눠 담기)만 다시 나오는지",
    "안내 글이 재촉하는 말로 들리지 않는지, 휴대폰에서 글자가 잘 읽히는지",
];

const tapRing = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink";

interface Run {
    id: number;
    mode: RunMode;
}

/** 단계 이름을 사람이 읽는 말로 */
const stepTitle = (id: string) => TUTORIAL_STEPS.find((step) => step.id === id)?.title ?? id;

export default function TutorialLab() {
    const [record, setRecord] = useState<LabRecord>(EMPTY_RECORD);
    const [loaded, setLoaded] = useState(false);
    const [run, setRun] = useState<Run>({ id: 0, mode: "app" });

    // 기기에 적어 둔 시험 기록은 화면이 뜬 뒤에 읽는다
    useEffect(() => {
        setRecord(readRecord());
        setLoaded(true);
    }, []);

    useEffect(() => {
        if (loaded) writeRecord(record);
    }, [record, loaded]);

    const setSeen = useCallback((seen: SeenState) => setRecord((current) => ({ ...current, seen })), []);
    const setStyle = (style: HintStyle) => setRecord((current) => ({ ...current, style }));
    const start = useCallback((mode: RunMode, seen?: SeenState) => {
        if (seen) setRecord((current) => ({ ...current, seen }));
        setRun((current) => ({ id: current.id + 1, mode }));
    }, []);

    const pending = pendingSteps(record.seen);

    return (
        <PageShell className="space-y-8 break-keep">
            <PageHeader
                title="시험: 처음 쓰는 사람을 위한 사용법 안내"
                description="짧은 소개, 기능을 처음 쓸 때 한 번 나오는 안내, 견본 사진으로 연습하기를 모의 화면에서 봐요. 앱 화면은 바뀌지 않고, 아무것도 기록하지 않아요."
                backHref="/dev/lab"
            />

            <Card padding="sm" className="space-y-2">
                <Text size="sm" weight="bold">
                    무엇을 보면 되나요?
                </Text>
                <ul className="list-disc space-y-1 pl-5">
                    {CHECKS.map((check) => (
                        <li key={check}>
                            <Text size="sm" tone="muted" as="span">
                                {check}
                            </Text>
                        </li>
                    ))}
                </ul>
            </Card>

            <Section title="어떤 사람으로 볼까요?" description="누르면 아래 모의 화면이 처음부터 다시 시작해요.">
                <div className="grid gap-2">
                    <ScenarioButton
                        title="처음 쓰는 사람"
                        detail="소개부터 보고, 빠른 등록의 안내를 하나씩 만나요."
                        onClick={() => start("app", { ...EMPTY_SEEN })}
                    />
                    <ScenarioButton
                        title="판 1을 본 사람(돌아온 사람)"
                        detail={`그 뒤 판 ${TUTORIAL_VERSION}에서 바뀐 '${changedSince(1)
                            .map((step) => step.title)
                            .join("', '")}'만 다시 나와요. 시험을 위한 가정이에요.`}
                        onClick={() => start("app", seenUpTo(1))}
                    />
                    <ScenarioButton
                        title="견본 사진으로 연습하기"
                        detail="다섯 단계를 차례로 직접 해 봐요. 사진은 그림이고 기록에 남지 않아요."
                        onClick={() => start("practice")}
                    />
                </div>
            </Section>

            <Section title="안내 모양" description="같은 안내를 두 가지 자리로 견줘 봐요.">
                <div role="radiogroup" aria-label="안내 모양" className="grid grid-cols-2 gap-2">
                    {HINT_STYLES.map((style) => {
                        const on = record.style === style.id;
                        return (
                            <button
                                key={style.id}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                onClick={() => setStyle(style.id)}
                                className={cn(
                                    "sticker sticker-press min-h-12 rounded-nemo px-3 py-2 text-left",
                                    on ? "bg-ink text-paper" : "bg-paper text-ink",
                                    tapRing,
                                )}
                            >
                                <span className="block text-base font-bold">{style.title}</span>
                                <span className={cn("block text-xs", on ? "text-paper/80" : "text-ink-soft")}>
                                    {style.detail}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </Section>

            <Section
                title="모의 화면"
                description="앱을 흉내 낸 작은 화면이에요. 안의 하단 메뉴로 홈·등록·마이를 오갈 수 있어요."
            >
                {loaded && (
                    <MockApp
                        key={run.id}
                        mode={run.mode}
                        style={record.style}
                        seen={record.seen}
                        onSeenChange={setSeen}
                        onStartPractice={() => start("practice")}
                        onEndPractice={() => start("app")}
                    />
                )}
                <p role="status" className="mt-3 text-sm text-ink-soft">
                    {record.seen.off
                        ? "안내를 껐어요. 모의 화면의 마이에서 다시 켤 수 있어요."
                        : pending.length > 0
                          ? `남은 안내: ${pending.map((step) => stepTitle(step.id)).join(" · ")}`
                          : "남은 안내가 없어요. 이 기기는 모두 봤어요."}
                </p>
            </Section>

            <Section
                title="안내 목록 — 한 파일에 모아요"
                description="문구와 가리키는 자리를 한 파일에 둬요. 흐름을 바꾸면 이 목록만 고치고, 바꾼 단계의 판을 올려요."
            >
                <Card padding="sm" className="space-y-3">
                    <Text size="sm" weight="bold">
                        지금 판: {TUTORIAL_VERSION} · 소개 {INTRO_CARDS.length}장
                    </Text>
                    <ol className="space-y-3">
                        {TUTORIAL_STEPS.map((step, index) => {
                            const seenAt = record.seen.steps[step.id];
                            return (
                                <li key={step.id} className="border-b border-line pb-3 last:border-b-0 last:pb-0">
                                    <p className="text-base font-bold">
                                        {index + 1}. {step.title}
                                    </p>
                                    <p className="text-sm text-ink-soft">{step.text}</p>
                                    <p className="mt-1 text-xs text-ink-soft">
                                        화면 {step.screen === "quick" ? "빠른 등록" : "홈"} · 가리키는 곳{" "}
                                        <code className="font-sans">{step.anchor}</code> · 판 {step.since} ·{" "}
                                        {seenAt ? `판 ${seenAt}에서 봄` : "아직 안 봄"}
                                    </p>
                                </li>
                            );
                        })}
                    </ol>
                </Card>
            </Section>

            <div className="space-y-2">
                <button
                    type="button"
                    onClick={() => {
                        clearRecord();
                        setRecord(EMPTY_RECORD);
                        setRun((current) => ({ id: current.id + 1, mode: "app" }));
                    }}
                    className={cn(
                        "sticker sticker-press min-h-12 w-full rounded-nemo bg-paper px-4 text-base font-bold text-ink",
                        tapRing,
                    )}
                >
                    이 시험의 기록 지우기
                </button>
                <Text size="xs" tone="muted">
                    이 기기에 적어 둔 &lsquo;본 안내&rsquo;와 안내 모양만 지워요. 내 굿즈 기록은 건드리지 않아요.
                </Text>
            </div>
        </PageShell>
    );
}

function ScenarioButton({ title, detail, onClick }: { title: string; detail: string; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn("sticker sticker-press min-h-12 rounded-nemo bg-paper px-4 py-3 text-left", tapRing)}
        >
            <span className="block text-base font-bold">{title}</span>
            <span className="block text-sm text-ink-soft">{detail}</span>
        </button>
    );
}
