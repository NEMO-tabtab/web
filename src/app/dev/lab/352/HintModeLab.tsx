"use client";

import { Card, Chip, Heading, PageHeader, PageShell, Section, Text } from "@/components/common";
import { HINT_KINDS, HINT_MODES, HINT_MODE_ORDER, isHintVisible, writeHintMode, type HintKind } from "@/lib/hints";
import { useHintMode } from "@/lib/useHintMode";

import { OBSERVE, TASKS } from "./tasks";

const KIND_ORDER = Object.keys(HINT_KINDS) as HintKind[];

/*
 * 이 화면 자신의 안내는 설명 부품(Hint)이나 화면 부제를 쓰지 않는다 — 모드를 '끄기'로 바꿔도 이 화면은 읽혀야 한다.
 */
export default function HintModeLab() {
    const mode = useHintMode();

    return (
        <PageShell className="space-y-8">
            <PageHeader title="시험: 설명 끄기" backHref="/dev/lab" />

            <Text size="sm" tone="muted">
                설명 문장이 없어도 쓸 수 있는지 사람이 써 보게 하는 시험이에요(#352). 모드는 이 기기에만 저장돼요.
                개인정보·AI 전송·공유·삭제 같은 고지와 경고, 오류 문구는 어떤 모드에서도 보여요.
            </Text>

            <Section title="지금 모드" titleAs="h2">
                <div className="flex flex-wrap gap-2" role="group" aria-label="설명 보이기 모드">
                    {HINT_MODE_ORDER.map((key) => (
                        <Chip
                            key={key}
                            selected={mode === key}
                            aria-pressed={mode === key}
                            onClick={() => writeHintMode(key)}
                        >
                            {HINT_MODES[key].title}
                        </Chip>
                    ))}
                </div>
                <Text size="sm" tone="muted" role="status">
                    {HINT_MODES[mode].description}
                </Text>
                <Card padding="sm" className="space-y-2">
                    <Heading level={3} as="h3">
                        모드마다 보이는 설명
                    </Heading>
                    <ul className="space-y-1.5">
                        {KIND_ORDER.map((kind) => (
                            <li key={kind} className="flex items-start justify-between gap-3">
                                <span>
                                    <Text size="sm" weight="bold">
                                        {HINT_KINDS[kind].title}
                                    </Text>
                                    <Text size="xs" tone="muted">
                                        {HINT_KINDS[kind].example}
                                    </Text>
                                </span>
                                <Text size="sm" className="shrink-0">
                                    {isHintVisible(kind, mode) ? "보여요" : "숨겨요"}
                                </Text>
                            </li>
                        ))}
                    </ul>
                    <Text size="xs" tone="muted">
                        설명이라고 표지를 단 14곳(화면 부제, 구역 부제, 빈 화면 안내, 입력 칸 힌트)만 이 모드를 따라요.
                        표지를 달지 않은 문장(경고, 고지, 오류, 주소, 상태 설명)은 어떤 모드에서도 그대로 보여요.
                    </Text>
                </Card>
            </Section>

            <Section title="사람에게 시킬 과제" titleAs="h2">
                <Text size="sm" tone="muted">
                    모드를 {"'끄기'"}로 바꾼 다음, 아래 말을 그대로 읽어 주고 시작 화면을 열어 줘요. 화면의 낱말(버튼
                    이름 등)은 미리 알려 주지 않아요. 끝나면 이 화면으로 돌아와 다음 과제를 시켜요.
                </Text>
                <ol className="space-y-3">
                    {TASKS.map((task, index) => (
                        <li key={task.id}>
                            <Card padding="sm" className="space-y-2">
                                <Text size="sm" weight="bold">
                                    {index + 1}. {task.say}
                                </Text>
                                <Text size="xs" tone="muted">
                                    끝난 것으로 보는 때: {task.done}
                                </Text>
                                <Chip href={task.href}>{task.from} 열기</Chip>
                            </Card>
                        </li>
                    ))}
                </ol>
            </Section>

            <Section title="과제마다 적을 것" titleAs="h2">
                <ul className="list-disc space-y-1 pl-5">
                    {OBSERVE.map((line) => (
                        <li key={line}>
                            <Text size="sm">{line}</Text>
                        </li>
                    ))}
                </ul>
                <Text size="xs" tone="muted">
                    통과 기준(제안, 정해지지 않음): 5명 중 4명이 처음 누른 곳이 맞고, 90초 안에 끝내고, 멈칫하거나
                    되돌아간 횟수가 0~1회.
                </Text>
            </Section>

            <Text size="xs" tone="muted">
                시험이 끝나면 {"'전체'"}로 되돌려 주세요. 되돌리지 않으면 이 기기의 앱은 계속 설명이 줄어든 모습으로
                보여요.
            </Text>
        </PageShell>
    );
}
