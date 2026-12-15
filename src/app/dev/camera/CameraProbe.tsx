"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Card, PageHeader, PageShell, Section, Text } from "@/components/common";
import { openCamera, type Camera } from "@/lib/barcode/camera";
import {
    describeCamera,
    formatReport,
    sharpnessScore,
    type CameraSnapshot,
    type ReportRow,
} from "@/lib/barcode/cameraReport";
import { toLuminance } from "@/lib/barcode/decoder";

/*
 * 바코드 스캐너가 쓰는 카메라 열기(`openCamera`)를 그대로 써서 카메라를 켜고, 휴대폰이 알려 주는 기능과 지금 설정,
 * 화면 한가운데의 선명도를 보여 준다(#507). 초점이 안 맞는다는 말을 들었을 때 "카메라가 초점 요청을 받는지,
 * 확대가 실제로 걸리는지, 어느 렌즈가 열렸는지"를 짐작이 아니라 값으로 보려는 화면이다.
 */

/** 선명도를 재는 한가운데 조각의 한 변(영상 픽셀). 줄이지 않고 그대로 재야 막대 가장자리가 살아 있다 */
const SAMPLE_SIDE = 320;
const SAMPLE_EVERY_MS = 250;
/** 최근 이만큼의 점수 가운데 가장 큰 값을 '최근 최고'로 본다(약 10초) */
const WINDOW = 40;

type Phase = "idle" | "starting" | "on";

type UaHints = { model?: string; platformVersion?: string };

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const asRecord = (value: unknown): Record<string, unknown> =>
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

function trackOf(video: HTMLVideoElement | null): MediaStreamTrack | null {
    const stream = video?.srcObject;
    return typeof MediaStream !== "undefined" && stream instanceof MediaStream
        ? (stream.getVideoTracks()[0] ?? null)
        : null;
}

async function readDevices(): Promise<string[]> {
    try {
        const all = await navigator.mediaDevices.enumerateDevices();
        return all.filter((device) => device.kind === "videoinput").map((device) => device.label || "(이름 없음)");
    } catch {
        return [];
    }
}

async function readHints(): Promise<UaHints> {
    const data = (
        navigator as Navigator & {
            userAgentData?: { getHighEntropyValues: (hints: string[]) => Promise<Record<string, string>> };
        }
    ).userAgentData;
    if (!data) return {};
    try {
        const values = await data.getHighEntropyValues(["model", "platformVersion"]);
        return { model: values.model || undefined, platformVersion: values.platformVersion || undefined };
    } catch {
        return {};
    }
}

/** 앱이 카메라를 열 때 요청하는 확대 — 확대 단계가 있는 카메라에서만 요청한다(`openCamera`) */
const requestedZoomOf = (camera: Camera): number | undefined =>
    camera.zoomLevels.length > 1 ? (camera.zoomLevels.includes(2) ? 2 : camera.zoomLevels[0]) : undefined;

export default function CameraProbe() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const cameraRef = useRef<Camera | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const scoresRef = useRef<number[]>([]);
    const runRef = useRef(0);
    /** 마지막으로 요청한 확대 — 처음에는 앱이 카메라를 열면서 요청한 값, 그 뒤에는 이 화면에서 누른 값 */
    const requestedZoomRef = useRef<number | undefined>(undefined);

    const [phase, setPhase] = useState<Phase>("idle");
    const [error, setError] = useState<string | null>(null);
    const [rows, setRows] = useState<ReportRow[]>([]);
    const [tests, setTests] = useState<string[]>([]);
    const [score, setScore] = useState<number | null>(null);
    const [peak, setPeak] = useState(0);
    const [torchOn, setTorchOn] = useState(false);
    const [copied, setCopied] = useState(false);
    const [manualDistance, setManualDistance] = useState<number | null>(null);
    /** 카메라가 알려 준 기능 — 화면을 그릴 때 카메라를 읽지 않으려고 켤 때·다시 읽을 때 담아 둔다 */
    const [capabilities, setCapabilities] = useState<Record<string, unknown>>({});
    const [canTorch, setCanTorch] = useState(false);

    const log = useCallback((line: string) => setTests((current) => [...current, line]), []);

    const read = useCallback(async () => {
        const video = videoRef.current;
        const camera = cameraRef.current;
        const track = trackOf(video);
        if (!video || !camera || !track) return;
        const snapshot: CameraSnapshot = {
            label: track.label,
            video: { width: video.videoWidth, height: video.videoHeight },
            settings: asRecord(track.getSettings?.()),
            capabilities: asRecord(track.getCapabilities?.()),
            supported: asRecord(navigator.mediaDevices.getSupportedConstraints?.()),
            devices: await readDevices(),
            userAgent: navigator.userAgent,
            hints: await readHints(),
            requestedZoom: requestedZoomRef.current,
        };
        setCapabilities(snapshot.capabilities);
        setRows(describeCamera(snapshot));
    }, []);

    const stop = useCallback(() => {
        runRef.current += 1;
        cameraRef.current?.stop();
        cameraRef.current = null;
        scoresRef.current = [];
        setScore(null);
        setPeak(0);
        setTorchOn(false);
        setCanTorch(false);
        setCapabilities({});
        setRows([]);
        setPhase("idle");
    }, []);

    const start = useCallback(async () => {
        const video = videoRef.current;
        if (!video || cameraRef.current) return;
        const run = (runRef.current += 1);
        setError(null);
        setTests([]);
        setCopied(false);
        setPhase("starting");
        try {
            const camera = await openCamera(video);
            if (run !== runRef.current) {
                camera.stop();
                return;
            }
            cameraRef.current = camera;
            requestedZoomRef.current = requestedZoomOf(camera);
            setCanTorch(camera.canTorch);
            setPhase("on");
            await read();
            const range = asRecord(asRecord(trackOf(video)?.getCapabilities?.()).focusDistance);
            setManualDistance(typeof range.min === "number" ? range.min : null);
        } catch (failure) {
            if (run !== runRef.current) return;
            setError(failure instanceof Error ? `${failure.name}: ${failure.message}` : "카메라를 열지 못했어요.");
            setPhase("idle");
        }
    }, [read]);

    // 한가운데 조각의 선명도를 일정한 간격으로 잰다
    useEffect(() => {
        if (phase !== "on") return;
        const timer = setInterval(() => {
            const video = videoRef.current;
            if (!video || video.readyState < 2 || video.videoWidth === 0) return;
            const side = Math.min(SAMPLE_SIDE, video.videoWidth, video.videoHeight);
            const canvas = (canvasRef.current ??= document.createElement("canvas"));
            canvas.width = side;
            canvas.height = side;
            const context = canvas.getContext("2d", { willReadFrequently: true });
            if (!context) return;
            context.drawImage(
                video,
                (video.videoWidth - side) / 2,
                (video.videoHeight - side) / 2,
                side,
                side,
                0,
                0,
                side,
                side,
            );
            const image = context.getImageData(0, 0, side, side);
            const value = sharpnessScore(toLuminance(image.data), side, side);
            scoresRef.current = [...scoresRef.current.slice(-(WINDOW - 1)), value];
            setScore(value);
            setPeak(Math.max(...scoresRef.current));
        }, SAMPLE_EVERY_MS);
        return () => clearInterval(timer);
    }, [phase]);

    // 화면을 떠나거나 앱을 내리면 카메라를 끈다
    useEffect(() => {
        const onHide = () => {
            if (document.hidden) stop();
        };
        document.addEventListener("visibilitychange", onHide);
        return () => {
            document.removeEventListener("visibilitychange", onHide);
            stop();
        };
    }, [stop]);

    /** 최근 몇 번의 점수 가운데 가장 큰 값 — 순간적으로 흔들린 한 장에 휘둘리지 않게 */
    const recent = (count = 3) => Math.max(0, ...scoresRef.current.slice(-count));

    const refocusOnce = async () => {
        const camera = cameraRef.current;
        if (!camera) return;
        const before = recent();
        const sent = await camera.refocus();
        await wait(500);
        log(
            sent
                ? `초점 한 번 맞추기를 요청함 → 선명도 ${before} → ${recent()}`
                : "초점 한 번 맞추기를 요청하지 못함(이 카메라는 요청을 받는다고 알리지 않음)",
        );
        await read();
    };

    const tryZoom = async (level: number) => {
        const track = trackOf(videoRef.current);
        if (!track) return;
        const before = recent();
        requestedZoomRef.current = level;
        try {
            await track.applyConstraints({ advanced: [{ zoom: level } as MediaTrackConstraintSet] });
        } catch {
            log(`확대 ${level}배 요청이 거절됨`);
            return;
        }
        await wait(500);
        const now = asRecord(track.getSettings?.()).zoom;
        log(
            `확대 ${level}배 요청 → 설정 ${typeof now === "number" ? now : "알려 주지 않음"}, 선명도 ${before} → ${recent()}`,
        );
        await read();
    };

    const toggleTorch = async () => {
        const camera = cameraRef.current;
        if (!camera) return;
        const next = !torchOn;
        const ok = await camera.setTorch(next);
        if (ok) setTorchOn(next);
        log(`손전등 ${next ? "켜기" : "끄기"} ${ok ? "요청함" : "거절됨"}`);
    };

    const applyManual = async (distance: number) => {
        setManualDistance(distance);
        const track = trackOf(videoRef.current);
        try {
            await track?.applyConstraints({
                advanced: [{ focusMode: "manual", focusDistance: distance } as MediaTrackConstraintSet],
            });
        } catch {
            // 받아 주지 않는 카메라 — 아래 '기록'에서 설정을 확인한다
        }
    };

    const logManual = async () => {
        const track = trackOf(videoRef.current);
        await wait(300);
        const settings = asRecord(track?.getSettings?.());
        log(
            `수동 초점 ${manualDistance ?? "?"} 요청 → 설정 모드 ${String(settings.focusMode ?? "알려 주지 않음")}, 거리 ${String(
                settings.focusDistance ?? "알려 주지 않음",
            )}, 선명도 ${recent()}`,
        );
        await read();
    };

    const backToAuto = async () => {
        const track = trackOf(videoRef.current);
        try {
            await track?.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] });
        } catch {
            // 받아 주지 않는 카메라
        }
        await wait(300);
        log(
            `계속 초점 맞추기로 되돌림 → 설정 ${String(asRecord(track?.getSettings?.()).focusMode ?? "알려 주지 않음")}`,
        );
        await read();
    };

    const report = formatReport(rows, tests);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(report);
            setCopied(true);
        } catch {
            setCopied(false);
        }
    };

    const range = asRecord(capabilities.focusDistance);
    const distanceRange =
        typeof range.min === "number" && typeof range.max === "number" && range.max > range.min
            ? {
                  min: range.min,
                  max: range.max,
                  step: typeof range.step === "number" && range.step > 0 ? range.step : 0.01,
              }
            : null;
    const zoomRange = asRecord(capabilities.zoom);
    const zoomChoices = [1, 2, 3, 4].filter(
        (level) =>
            typeof zoomRange.min === "number" &&
            typeof zoomRange.max === "number" &&
            level >= zoomRange.min &&
            level <= zoomRange.max,
    );
    const barPercent = score !== null && peak > 0 ? Math.round((score / peak) * 100) : 0;
    const on = phase === "on";

    return (
        <PageShell className="space-y-8">
            <PageHeader
                title="카메라 정보"
                description="휴대폰이 웹에서 카메라의 초점·확대를 어떻게 알려 주는지 봐요. 바코드가 잘 안 맞을 때 아래 글을 복사해서 보내 주세요."
                backHref="/dev/api-live"
            />

            <Section
                title="카메라"
                description="바코드 스캐너와 같은 방법으로 카메라를 켜요. 아무것도 저장하거나 보내지 않아요."
            >
                <Card padding="sm" className="space-y-3">
                    <div className="sticker relative aspect-[3/4] w-full overflow-hidden rounded-nemo bg-ink">
                        <video
                            ref={videoRef}
                            muted
                            playsInline
                            className="absolute inset-0 h-full w-full object-cover"
                        />
                        {on && (
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-1/2 top-1/2 size-16 -translate-x-1/2 -translate-y-1/2 rounded-nemo border-2 border-paper/70"
                            />
                        )}
                    </div>
                    {error && (
                        <Text size="xs" tone="danger" role="alert">
                            {error}
                        </Text>
                    )}
                    <div className="flex gap-2">
                        <Button size="sm" onClick={() => void start()} disabled={phase !== "idle"}>
                            {phase === "starting" ? "켜는 중…" : "카메라 켜기"}
                        </Button>
                        <Button size="sm" variant="outline" onClick={stop} disabled={phase === "idle"}>
                            끄기
                        </Button>
                    </div>
                </Card>
            </Section>

            <Section
                title="선명도"
                description="화면 한가운데 작은 네모 안의 또렷한 정도예요. 휴대폰을 앞뒤로 움직이며 숫자가 오르내리는지 보세요."
            >
                <Card padding="sm" className="space-y-2">
                    <p className="font-sans text-2xl font-bold tabular-nums" aria-live="off">
                        {score ?? "—"}
                        <span className="ml-2 text-xs font-normal text-ink-soft">최근 최고 {on ? peak : "—"}</span>
                    </p>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-cream">
                        <div className="h-full bg-ink" style={{ width: `${barPercent}%` }} />
                    </div>
                    <Text size="xs" tone="muted">
                        숫자 자체에는 뜻이 없어요. 같은 물건을 비출 때 초점이 맞으면 커지고 흐리면 0 에 가까워져요.
                    </Text>
                </Card>
            </Section>

            <Section title="눌러 보기" description="누를 때마다 아래 '눌러 본 것'에 결과가 쌓여요.">
                <Card padding="sm" className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" disabled={!on} onClick={() => void refocusOnce()}>
                            초점 한 번 맞추기
                        </Button>
                        {zoomChoices.map((level) => (
                            <Button
                                key={level}
                                size="sm"
                                variant="secondary"
                                disabled={!on}
                                onClick={() => void tryZoom(level)}
                            >
                                확대 {level}배
                            </Button>
                        ))}
                        {canTorch && (
                            <Button size="sm" variant="secondary" disabled={!on} onClick={() => void toggleTorch()}>
                                손전등 {torchOn ? "끄기" : "켜기"}
                            </Button>
                        )}
                        <Button size="sm" variant="outline" disabled={!on} onClick={() => void read()}>
                            값 다시 읽기
                        </Button>
                    </div>

                    {distanceRange && (
                        <div className="space-y-2">
                            <Text size="xs" tone="muted">
                                수동 초점 — 카메라가 초점 거리를 받아 주는지 봐요. 움직인 뒤 ‘기록’을 누르세요.
                            </Text>
                            <input
                                type="range"
                                aria-label="수동 초점 거리"
                                min={distanceRange.min}
                                max={distanceRange.max}
                                step={distanceRange.step}
                                value={manualDistance ?? distanceRange.min}
                                disabled={!on}
                                onChange={(event) => void applyManual(Number(event.target.value))}
                                className="w-full"
                            />
                            <div className="flex items-center gap-2">
                                <span className="font-sans text-xs tabular-nums text-ink-soft">
                                    {manualDistance !== null ? manualDistance.toFixed(2) : "—"}
                                </span>
                                <Button size="sm" variant="outline" disabled={!on} onClick={() => void logManual()}>
                                    기록
                                </Button>
                                <Button size="sm" variant="outline" disabled={!on} onClick={() => void backToAuto()}>
                                    자동으로 되돌리기
                                </Button>
                            </div>
                        </div>
                    )}
                </Card>
            </Section>

            <Section
                title="읽은 값"
                description="카메라가 알려 준 값을 그대로 옮겼어요(초점 거리의 어느 쪽이 가까운 쪽인지는 따로 확인해야 해요)."
            >
                <Card padding="sm" className="space-y-3">
                    {rows.length === 0 ? (
                        <Text size="xs" tone="muted">
                            카메라를 켜면 여기에 채워져요.
                        </Text>
                    ) : (
                        <dl className="space-y-2 text-sm">
                            {rows.map((row) => (
                                <div key={row.label}>
                                    <dt className="text-xs font-bold text-ink-soft">{row.label}</dt>
                                    <dd className="break-words">{row.value}</dd>
                                    {row.note && <dd className="text-xs font-bold text-danger">{row.note}</dd>}
                                </div>
                            ))}
                        </dl>
                    )}
                </Card>
            </Section>

            <Section
                title="복사할 글"
                description="이 글을 그대로 복사해서 보내 주세요. 기기 이름과 브라우저 정보가 들어 있어요."
            >
                <Card padding="sm" className="space-y-3">
                    <textarea
                        readOnly
                        value={report}
                        rows={12}
                        aria-label="복사할 글"
                        className="w-full rounded-nemo border-2 border-ink bg-paper p-3 font-mono text-xs"
                    />
                    <div className="flex items-center gap-2">
                        <Button size="sm" disabled={rows.length === 0} onClick={() => void copy()}>
                            복사
                        </Button>
                        {copied && (
                            <Text size="xs" role="status">
                                복사했어요
                            </Text>
                        )}
                    </div>
                </Card>
            </Section>
        </PageShell>
    );
}
