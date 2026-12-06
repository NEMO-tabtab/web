"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Badge, Button, Card, PageHeader, PageShell, Section, Text } from "@/components/common";
import { readEnv, type EnvDetail } from "@/lib/models/env";
import { REASON_TEXT, decidePrefetch } from "@/lib/models/policy";
import { missingFiles, prefetchAsset, type PrefetchProgress } from "@/lib/models/prefetch";
import { MODEL_ASSETS, assetBytes, type Delivery, type ModelAsset } from "@/lib/models/registry";

const DELIVERY_TEXT: Record<Delivery, string> = {
    install: "설치 때 함께 받기",
    background: "백그라운드로 받아 두기",
    demand: "쓸 때 받기",
};

const toMb = (bytes: number) =>
    bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`;

interface AssetState {
    missing: string[];
    progress?: PrefetchProgress;
    running: boolean;
    result?: string;
}

export default function ModelsStatus() {
    const [env, setEnv] = useState<EnvDetail | null>(null);
    const [states, setStates] = useState<Record<string, AssetState>>({});
    const controllers = useRef<Record<string, AbortController>>({});

    const refresh = useCallback(async () => {
        setEnv(await readEnv());
        const next: Record<string, AssetState> = {};
        for (const asset of MODEL_ASSETS) {
            const missing = (await missingFiles(asset).catch(() => asset.files)).map((file) => file.url);
            next[asset.id] = { missing, running: false };
        }
        setStates((current) => {
            const merged = { ...next };
            for (const [id, state] of Object.entries(current)) {
                if (state.running) merged[id] = state;
            }
            return merged;
        });
    }, []);

    useEffect(() => {
        void refresh();
        const controllersNow = controllers.current;
        return () => {
            for (const controller of Object.values(controllersNow)) controller.abort();
        };
    }, [refresh]);

    async function download(asset: ModelAsset) {
        const controller = new AbortController();
        controllers.current[asset.id] = controller;
        setStates((current) => ({
            ...current,
            [asset.id]: { ...current[asset.id], running: true, result: undefined },
        }));
        const startedAt = performance.now();
        const result = await prefetchAsset(asset, {
            signal: controller.signal,
            onProgress: (progress) =>
                setStates((current) => ({ ...current, [asset.id]: { ...current[asset.id], progress, running: true } })),
        });
        const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
        const text =
            result === "done" ? `받았어요 (${seconds}초)` : result === "aborted" ? "멈췄어요" : "받지 못했어요";
        const missing = (await missingFiles(asset).catch(() => asset.files)).map((file) => file.url);
        setStates((current) => ({ ...current, [asset.id]: { missing, running: false, result: text } }));
        setEnv(await readEnv());
    }

    return (
        <PageShell className="space-y-8">
            <PageHeader
                title="모델 받기 상태"
                description="기기 안에서 도는 모델을 미리 받아 두었는지 봐요. 앱을 쓰다 한가할 때 Wi-Fi 에서 저절로 받아요."
                backHref="/dev/api-live"
            />

            <Section title="받아 둔 것">
                <div className="space-y-3">
                    {MODEL_ASSETS.map((asset) => {
                        const state = states[asset.id];
                        const total = assetBytes(asset);
                        const cached = state ? state.missing.length === 0 : null;
                        const decision = env ? decidePrefetch(env, total) : null;
                        const percent = state?.progress
                            ? Math.round((state.progress.loaded / state.progress.total) * 100)
                            : 0;
                        return (
                            <Card key={asset.id} padding="sm" className="space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="break-keep text-sm font-bold">{asset.label}</p>
                                        <p className="text-xs text-ink-soft">
                                            {DELIVERY_TEXT[asset.delivery]} · {toMb(total)} · 파일 {asset.files.length}
                                            개
                                        </p>
                                    </div>
                                    <Badge variant={cached ? "ink" : "neutral"}>
                                        {cached === null ? "확인 중" : cached ? "받아 둠" : "아직"}
                                    </Badge>
                                </div>

                                <ul className="space-y-1">
                                    {asset.files.map((file) => (
                                        <li
                                            key={file.url}
                                            className="flex items-center justify-between gap-2 text-[12px]"
                                        >
                                            <span className="min-w-0 truncate">{file.url.split("/").pop()}</span>
                                            <span className="shrink-0 font-sans tabular-nums text-ink-soft">
                                                {state ? (state.missing.includes(file.url) ? "없음" : "있음") : "…"} ·{" "}
                                                {toMb(file.bytes)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>

                                {decision && (
                                    <Text size="xs" tone="muted">
                                        저절로 받아도 되는지: {decision.run ? "예" : "아니요"} —{" "}
                                        {REASON_TEXT[decision.reason]}
                                    </Text>
                                )}

                                {state?.running && (
                                    <div className="space-y-1" aria-live="polite">
                                        <div className="h-2 w-full overflow-hidden rounded-full bg-cream">
                                            <div className="h-full bg-ink" style={{ width: `${percent}%` }} />
                                        </div>
                                        <p className="font-sans text-xs tabular-nums text-ink-soft">
                                            {percent}% · {state.progress ? toMb(state.progress.loaded) : "0MB"} /{" "}
                                            {toMb(total)}
                                        </p>
                                    </div>
                                )}
                                {state?.result && <Text size="xs">{state.result}</Text>}

                                <div className="flex gap-2">
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        disabled={state?.running || cached === true}
                                        onClick={() => void download(asset)}
                                    >
                                        지금 받기
                                    </Button>
                                    {state?.running && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => controllers.current[asset.id]?.abort()}
                                        >
                                            멈추기
                                        </Button>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            </Section>

            <Section title="이 기기" description="저절로 받을지 가르는 값이에요.">
                <Card padding="sm">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                        <Info label="온라인" value={env ? (env.online ? "예" : "아니요") : "—"} />
                        <Info label="서비스 워커" value={env ? (env.hasWorker ? "맡고 있어요" : "아직") : "—"} />
                        <Info label="연결 종류" value={env ? (env.connectionType ?? "알 수 없음") : "—"} />
                        <Info label="속도 등급" value={env ? (env.effectiveType ?? "알 수 없음") : "—"} />
                        <Info label="데이터 절약" value={env ? (env.saveData ? "켜짐" : "꺼짐") : "—"} />
                        <Info
                            label="저장 공간 보호"
                            value={
                                env
                                    ? env.persisted === undefined
                                        ? "알 수 없음"
                                        : env.persisted
                                          ? "허용됨"
                                          : "아님"
                                    : "—"
                            }
                        />
                        <Info
                            label="쓴 저장 공간"
                            value={env?.storage?.usage !== undefined ? toMb(env.storage.usage) : "—"}
                        />
                        <Info
                            label="쓸 수 있는 한도"
                            value={env?.storage?.quota !== undefined ? toMb(env.storage.quota) : "—"}
                        />
                    </dl>
                    <Button className="mt-4" size="sm" variant="outline" onClick={() => void refresh()}>
                        다시 확인
                    </Button>
                </Card>
            </Section>
        </PageShell>
    );
}

function Info({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="text-xs font-bold text-ink-soft">{label}</dt>
            <dd className="break-keep font-sans text-base font-bold tabular-nums">{value}</dd>
        </div>
    );
}
