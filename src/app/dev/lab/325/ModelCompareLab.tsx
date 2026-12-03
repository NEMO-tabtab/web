"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

import { Button, Card, Checkbox, Chip, Input, PageHeader, PageShell, Section, Text } from "@/components/common";
import { GOODS_IMAGE_EDGE } from "@/lib/ai/goodsRecognition";
import { LAB_MODELS, type LabResult } from "@/lib/ai/labCompare";
import { compareModels } from "@/lib/ai/labClient";
import { autoCutout } from "@/lib/cutout/engine";
import { cutoutForAi, loadToCanvas } from "@/lib/cutout/render";

import { summarize, toMarkdown, type Mark, type Row } from "./results";

/** 한 번에 비교할 수 있는 사진 수. 사진 한 장에 모델 수만큼 무료 한도를 쓴다 */
const MAX_PHOTOS = 20;

const MARKS: { id: Mark; label: string }[] = [
    { id: "right", label: "맞음" },
    { id: "wrong", label: "틀림" },
    { id: "unsure", label: "모름" },
];

/** 오리지 않고 긴 변만 줄인 JPEG — 오리기의 효과를 따로 보려고 */
async function plainJpeg(photo: Blob): Promise<Blob | null> {
    const canvas = await loadToCanvas(photo, GOODS_IMAGE_EDGE);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
}

/** 앱이 AI 로 보내는 것과 같은 그림. 오려서 흰 바탕에 놓고 긴 변을 줄인 JPEG */
async function prepare(photo: Blob, cut: boolean): Promise<Blob | null> {
    if (!cut) return plainJpeg(photo);
    const shape = await autoCutout(photo);
    return shape ? cutoutForAi(photo, shape.png, GOODS_IMAGE_EDGE) : null;
}

function Answer({ result }: { result: LabResult | undefined }) {
    if (!result)
        return (
            <Text size="xs" tone="muted">
                기다리는 중
            </Text>
        );
    if (result.answer === null) {
        return (
            <Text size="xs" tone="danger" weight="bold">
                답을 못 받음({result.error ?? "알 수 없음"}) · {result.ms}ms
            </Text>
        );
    }
    const { title, character, kind, brand } = result.answer;
    const empty = !title && !character && !kind && !brand;
    return (
        <div className="space-y-0.5">
            <Text size="xs" weight="bold" className="break-keep">
                {empty ? "모르겠대요" : [title, character, kind, brand].filter(Boolean).join(" · ")}
            </Text>
            <Text size="xs" tone="muted" className="font-sans tabular-nums">
                {result.ms}ms
            </Text>
        </div>
    );
}

export default function ModelCompareLab() {
    const [rows, setRows] = useState<Row[]>([]);
    const [cut, setCut] = useState(true);
    const [running, setRunning] = useState(false);
    const [copied, setCopied] = useState(false);
    const pickRef = useRef<HTMLInputElement>(null);
    const urls = useRef(new Map<string, string>());

    // 화면에서 빠질 때 미리보기 주소를 모두 푼다
    useEffect(() => {
        const held = urls.current;
        return () => held.forEach((url) => URL.revokeObjectURL(url));
    }, []);

    const patch = (id: string, change: Partial<Row>) =>
        setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...change } : row)));

    const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files ?? []).slice(0, MAX_PHOTOS - rows.length);
        event.target.value = "";
        const added = files.map((file, index): Row => {
            const id = `${Date.now()}-${index}`;
            urls.current.set(id, URL.createObjectURL(file));
            return { id, name: file.name, photo: file, status: "waiting", results: [], truth: "", marks: {} };
        });
        setRows((prev) => [...prev, ...added]);
    };

    const run = async () => {
        if (running) return;
        setRunning(true);
        // 사진 한 장씩 차례로 — 한꺼번에 보내면 무료 한도의 분당 횟수에 걸린다
        for (const row of rows.filter((each) => each.status === "waiting" || each.status === "failed")) {
            patch(row.id, { status: "sending" });
            try {
                const image = await prepare(row.photo, cut);
                if (!image) {
                    patch(row.id, { status: "uncut" });
                    continue;
                }
                const results = await compareModels(image);
                patch(row.id, results ? { status: "done", results } : { status: "failed" });
            } catch {
                patch(row.id, { status: "failed" });
            }
        }
        setRunning(false);
    };

    const remove = (id: string) => {
        const url = urls.current.get(id);
        if (url) URL.revokeObjectURL(url);
        urls.current.delete(id);
        setRows((prev) => prev.filter((row) => row.id !== id));
    };

    const waiting = rows.filter((row) => row.status === "waiting" || row.status === "failed").length;
    const summary = summarize(rows);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(toMarkdown(rows));
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopied(false);
        }
    };

    return (
        <PageShell className="space-y-6">
            <PageHeader
                title="시험: AI 모델 비교"
                description="같은 사진을 두 모델에 보내 답을 나란히 봐요."
                backHref="/dev/lab"
            />

            <Section title="먼저 읽어 주세요">
                <Card padding="sm" className="space-y-2">
                    <Text size="sm" className="break-keep">
                        누르면 사진을 Google의 AI(Gemini)로 보내요. 무료 등급이라 Google이 개선에 쓸 수 있고 사람이 볼
                        수도 있어요. 팀이 찍은 사진이나 공개된 굿즈 사진만 쓰세요.
                    </Text>
                    <Text size="xs" tone="muted" className="break-keep">
                        사진은 저장하지 않고, 이 화면을 닫으면 사라져요. 한 장에 모델 수만큼 무료 한도를 써요. 시험용
                        배포에 AI 키가 없으면 답을 받지 못해요.
                    </Text>
                </Card>
            </Section>

            <Section title="사진" description={`최대 ${MAX_PHOTOS}장. 정답을 아는 사진을 고르세요.`}>
                <input ref={pickRef} type="file" accept="image/*" multiple className="hidden" onChange={pick} />
                <div className="space-y-3">
                    <Checkbox
                        boxed
                        label="앱처럼 물건만 오려서 보내기 (처음 한 번 약 19MB를 받아요)"
                        checked={cut}
                        disabled={running}
                        onChange={(event) => setCut(event.target.checked)}
                    />
                    <div className="flex flex-wrap gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={running || rows.length >= MAX_PHOTOS}
                            onClick={() => pickRef.current?.click()}
                        >
                            사진 고르기
                        </Button>
                        <Button size="sm" isLoading={running} disabled={waiting === 0} onClick={() => void run()}>
                            {running ? "비교하는 중…" : `비교 시작 (${waiting}장)`}
                        </Button>
                    </div>
                </div>
            </Section>

            {rows.length > 0 && (
                <Section title="결과" description="정답을 적고, 각 모델의 답이 맞았는지 눌러 표시하세요.">
                    <ul className="space-y-3">
                        {rows.map((row, index) => (
                            <li key={row.id}>
                                <Card padding="sm" className="space-y-3">
                                    <div className="flex items-start gap-3">
                                        <div className="sticker checker relative h-16 w-16 shrink-0 overflow-hidden rounded-nemo">
                                            <Image
                                                src={urls.current.get(row.id) ?? ""}
                                                alt={`사진 ${index + 1}`}
                                                fill
                                                unoptimized
                                                sizes="64px"
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <Input
                                                aria-label={`사진 ${index + 1} 정답`}
                                                placeholder="정답 (작품 · 캐릭터)"
                                                value={row.truth}
                                                onChange={(event) => patch(row.id, { truth: event.target.value })}
                                            />
                                            {row.status === "uncut" && (
                                                <Text size="xs" tone="danger" role="status">
                                                    물건만 오려 내지 못해 보내지 않았어요.
                                                </Text>
                                            )}
                                            {row.status === "failed" && (
                                                <Text size="xs" tone="danger" role="status">
                                                    비교하지 못했어요. 시험용 배포인지, AI 키가 있는지 확인하세요.
                                                </Text>
                                            )}
                                            {row.status === "sending" && (
                                                <Text size="xs" tone="muted" role="status">
                                                    보내는 중…
                                                </Text>
                                            )}
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            aria-label={`사진 ${index + 1} 빼기`}
                                            disabled={running && row.status === "sending"}
                                            onClick={() => remove(row.id)}
                                        >
                                            빼기
                                        </Button>
                                    </div>
                                    {row.status === "done" && (
                                        <div className="grid grid-cols-2 gap-3">
                                            {LAB_MODELS.map((model) => (
                                                <div key={model.id} className="space-y-1.5">
                                                    <Text size="xs" tone="muted" weight="bold">
                                                        {model.label}
                                                    </Text>
                                                    <Answer
                                                        result={row.results.find((each) => each.model === model.id)}
                                                    />
                                                    <div
                                                        className="flex flex-wrap gap-1"
                                                        role="group"
                                                        aria-label={`${model.label} 판정`}
                                                    >
                                                        {MARKS.map((mark) => (
                                                            <Chip
                                                                key={mark.id}
                                                                selected={row.marks[model.id] === mark.id}
                                                                aria-pressed={row.marks[model.id] === mark.id}
                                                                onClick={() =>
                                                                    patch(row.id, {
                                                                        marks: {
                                                                            ...row.marks,
                                                                            [model.id]:
                                                                                row.marks[model.id] === mark.id
                                                                                    ? undefined
                                                                                    : mark.id,
                                                                        },
                                                                    })
                                                                }
                                                            >
                                                                {mark.label}
                                                            </Chip>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </Card>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}

            {summary.rated > 0 && (
                <Section title="합계" description={`판정을 표시한 사진 ${summary.rated}장 기준`}>
                    <Card padding="sm" className="space-y-3">
                        <ul className="space-y-1.5">
                            {summary.models.map((entry) => (
                                <li key={entry.model} className="flex items-center justify-between gap-3">
                                    <span className="text-[13px] font-bold">{entry.label}</span>
                                    <span className="font-sans text-[13px] tabular-nums">
                                        맞음 {entry.right} · 틀림 {entry.wrong} · 모름 {entry.unsure}
                                        {entry.avgMs !== null && ` · 평균 ${entry.avgMs}ms`}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <Button variant="outline" size="sm" onClick={() => void copy()}>
                            {copied ? "복사했어요" : "표로 복사해 이슈에 붙이기"}
                        </Button>
                    </Card>
                </Section>
            )}
        </PageShell>
    );
}
