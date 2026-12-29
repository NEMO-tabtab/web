"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { ShutterCatch } from "@/components/camera/ShutterCatch";
import { Button, Card, PageHeader, PageShell, Section, Text } from "@/components/common";
import { cn } from "@/lib/cn";

import { describeCameraError, formatBytes, summarizeShots, type Shot } from "./camera";

/** 빠른 등록이 담을 수 있는 장수와 같다(30장) */
const MAX_SHOTS = 30;

type CameraState =
    | { kind: "idle" }
    | { kind: "starting" }
    | { kind: "on"; width: number; height: number; label: string }
    | { kind: "error"; message: string };

export default function CameraLab() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const [camera, setCamera] = useState<CameraState>({ kind: "idle" });
    const [shots, setShots] = useState<Shot[]>([]);
    /** 찍은 순간의 움직임(#333). 셔터를 누를 때마다 번호가 바뀌어 처음부터 다시 돈다 */
    const [catching, setCatching] = useState<{ id: number; url: string | null; aspect: number } | null>(null);
    const catchSeq = useRef(0);
    /** 트랙 상태(live = 켜져 있음, ended = 꺼짐). 앱을 내렸다 올렸을 때 카메라가 이어지는지 본다 */
    const [trackState, setTrackState] = useState<string | null>(null);
    const [hiddenCount, setHiddenCount] = useState(0);
    const shotsRef = useRef<Shot[]>([]);
    shotsRef.current = shots;

    const stopStream = () => {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
    };

    // 화면에서 빠질 때 카메라를 끄고 미리보기 주소를 모두 푼다 — 켜 둔 채로 두면 배터리를 쓰고 카메라 표시등이 남는다
    useEffect(() => {
        return () => {
            stopStream();
            shotsRef.current.forEach((shot) => URL.revokeObjectURL(shot.url));
        };
    }, []);

    // 앱을 내렸다 올렸을 때(홈으로 갔다가 돌아옴 등) 카메라가 그대로인지 적는다
    useEffect(() => {
        const onChange = () => {
            if (document.visibilityState === "hidden") setHiddenCount((count) => count + 1);
            const track = streamRef.current?.getVideoTracks()[0];
            if (track) setTrackState(track.readyState);
        };
        document.addEventListener("visibilitychange", onChange);
        return () => document.removeEventListener("visibilitychange", onChange);
    }, []);

    const start = async () => {
        if (!navigator.mediaDevices?.getUserMedia) {
            setCamera({ kind: "error", message: "이 브라우저에서는 카메라를 열 수 없어요." });
            return;
        }
        setCamera({ kind: "starting" });
        try {
            // 뒤쪽 카메라를 먼저 찾고, 없으면 있는 카메라를 쓴다. 화질은 높게 부탁하되 못 내면 낮춘다
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
                audio: false,
            });
            streamRef.current = stream;
            const video = videoRef.current;
            if (!video) {
                stopStream();
                return;
            }
            video.srcObject = stream;
            await video.play();
            const track = stream.getVideoTracks()[0];
            track.addEventListener("ended", () => setTrackState("ended"));
            setTrackState(track.readyState);
            setCamera({
                kind: "on",
                width: video.videoWidth,
                height: video.videoHeight,
                label: track.label || "카메라",
            });
        } catch (error) {
            stopStream();
            setCamera({ kind: "error", message: describeCameraError(error) });
        }
    };

    const stop = () => {
        stopStream();
        setTrackState(null);
        setCamera({ kind: "idle" });
    };

    const shoot = async () => {
        const video = videoRef.current;
        if (!video || camera.kind !== "on" || shots.length >= MAX_SHOTS) return;
        const startedAt = performance.now();
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext("2d")?.drawImage(video, 0, 0);
        // 누르는 순간 바로 번쩍이고, 사진이 만들어지면(수십 ms) 카드에 넣는다
        const catchId = (catchSeq.current += 1);
        setCatching({ id: catchId, url: null, aspect: canvas.width / canvas.height });
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
        if (!blob) {
            setCatching((current) => (current?.id === catchId ? null : current));
            return;
        }
        const shot: Shot = {
            id: `${Date.now()}-${shotsRef.current.length}`,
            blob,
            url: URL.createObjectURL(blob),
            width: canvas.width,
            height: canvas.height,
            ms: Math.round(performance.now() - startedAt),
        };
        setShots((prev) => [...prev, shot]);
        setCatching((current) => (current?.id === catchId ? { ...current, url: shot.url } : current));
    };

    const clearShots = () => {
        shots.forEach((shot) => URL.revokeObjectURL(shot.url));
        setShots([]);
    };

    const total = summarizeShots(shots);
    const last = shots[shots.length - 1];
    const full = shots.length >= MAX_SHOTS;

    return (
        <PageShell className="space-y-6">
            <PageHeader
                title="시험: 앱 안 카메라"
                description="셔터를 계속 눌러도 되는지 봐요. 사진은 밖으로 보내지도 저장하지도 않아요."
                backHref="/dev/lab"
            />

            <Section title="카메라">
                <div className="space-y-3">
                    <div
                        className={cn(
                            "sticker relative overflow-hidden rounded-nemo bg-ink",
                            camera.kind === "on" ? "block" : "hidden",
                        )}
                    >
                        {/* iOS 에서는 playsInline 과 muted 가 있어야 화면 안에서 재생된다 */}
                        <video ref={videoRef} playsInline muted autoPlay className="block w-full" />
                        {catching && (
                            <ShutterCatch
                                key={catching.id}
                                photoUrl={catching.url}
                                aspect={catching.aspect}
                                onDone={() => setCatching((current) => (current?.id === catching.id ? null : current))}
                            />
                        )}
                    </div>
                    {/* 움직임은 화면 낭독기가 읽지 못하므로, 찍혔다는 사실은 글로도 전한다 */}
                    <span className="sr-only" role="status">
                        {shots.length > 0 ? `${shots.length}번째 사진을 찍었어요` : ""}
                    </span>

                    {camera.kind === "error" && (
                        <Text size="sm" tone="danger" weight="bold" role="alert">
                            {camera.message}
                        </Text>
                    )}
                    {camera.kind === "on" && (
                        <Text size="xs" tone="muted" className="font-sans tabular-nums" role="status">
                            {camera.label} · {camera.width}×{camera.height}
                            {trackState && ` · 상태 ${trackState}`}
                            {` · 화면을 벗어난 횟수 ${hiddenCount}`}
                        </Text>
                    )}

                    <div className="flex flex-wrap gap-2">
                        {camera.kind === "on" ? (
                            <>
                                <Button size="lg" disabled={full} onClick={() => void shoot()}>
                                    {full ? `${MAX_SHOTS}장 다 찍었어요` : "찰칵"}
                                </Button>
                                <Button variant="outline" size="lg" onClick={stop}>
                                    카메라 끄기
                                </Button>
                            </>
                        ) : (
                            <Button isLoading={camera.kind === "starting"} onClick={() => void start()}>
                                카메라 켜기
                            </Button>
                        )}
                    </div>
                    <Text size="xs" tone="muted" className="break-keep">
                        누르면 카메라를 켜요. 이 화면을 나가면 카메라가 꺼져요.
                    </Text>
                </div>
            </Section>

            <Section title="찍은 사진" description="이 화면을 닫으면 모두 사라져요.">
                <Card padding="sm" className="space-y-3">
                    <Text size="sm" weight="bold" className="font-sans tabular-nums">
                        {total.count}/{MAX_SHOTS}장 · {formatBytes(total.bytes)}
                        {total.avgMs !== null && ` · 한 장에 평균 ${total.avgMs}ms`}
                    </Text>
                    {last && (
                        <Text size="xs" tone="muted" className="font-sans tabular-nums">
                            마지막 한 장 {last.width}×{last.height} · {formatBytes(last.blob.size)} · {last.ms}ms
                        </Text>
                    )}
                    {shots.length > 0 && (
                        <ul className="grid grid-cols-5 gap-1.5">
                            {shots.map((shot, index) => (
                                <li
                                    key={shot.id}
                                    className="sticker relative aspect-square overflow-hidden rounded-nemo"
                                >
                                    <Image
                                        src={shot.url}
                                        alt={`찍은 사진 ${index + 1}`}
                                        fill
                                        unoptimized
                                        sizes="20vw"
                                        className="object-cover"
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                    {shots.length > 0 && (
                        <Button variant="outline" size="sm" onClick={clearShots}>
                            모두 지우기
                        </Button>
                    )}
                </Card>
            </Section>
        </PageShell>
    );
}
