import { useCallback, useEffect, useRef, useState } from "react";

import { DEV_TOOLS_ALWAYS_ON, isDevToolsUnlocked } from "@/lib/devTools";

import { type Camera } from "./camera";
import { createBarcodeDecoder, type BarcodeDecoder } from "./decoder";
import { createFocusAssist, tapToFrame, type FocusAssist } from "./focus";
import { CAMERA_PROBLEM_MESSAGES, cameraProblem, createScanConfirmer, guideSourceRect } from "./scan";
import { describeLensChoice, openScannerCamera, type LensChoice } from "./scannerCamera";

/*
 * 카메라를 켜서 바코드 한 개를 읽을 때까지의 일을 맡는 훅 — 스캔 화면(`/barcode`)과
 * 자세히 등록 화면의 바코드 칸에서 찍는 창(#399)이 함께 쓴다.
 * 번호를 확정하면 카메라를 끄고 `onScanned` 를 부른다. 화면에 들어오면 바로 켜고, 떠나거나 앱을 내리면 끈다.
 */

/** 해독할 영역(카메라 뷰 대비). 화면의 안내 사각형(80%×40%)보다 조금 넉넉하게 잡는다 */
const DECODE_AREA = { width: 0.9, height: 0.5 };
/** 해독할 그림의 최대 가로 픽셀. 이보다 크면 느려지기만 한다 */
const MAX_DECODE_WIDTH = 1280;
const DECODE_INTERVAL_MS = 80;
/** 화면을 눌러 초점을 맞출 때 누른 자리의 고리를 보여 주는 시간 */
const FOCUS_RING_MS = 900;

export type ScanPhase = "idle" | "starting" | "scanning";

/** 화면을 눌러 초점을 맞춘 자리 — 카메라 뷰의 왼쪽 위에서 잰 px. `id` 가 바뀌면 고리를 새로 그린다 */
export interface FocusRing {
    x: number;
    y: number;
    id: number;
}

export const SCAN_STATUS: Record<ScanPhase, string> = {
    idle: "대기 중",
    starting: "카메라를 켜는 중…",
    scanning: "스캔 중…",
};

export interface UseBarcodeCameraOptions {
    /** 번호를 확정했을 때. 이때 카메라는 이미 꺼져 있다 */
    onScanned: (code: string) => void;
    /** 스캔을 새로 시작할 때(카메라를 켜기 전) — 이전 결과를 비우는 데 쓴다 */
    onStart?: () => void;
}

export function useBarcodeCamera({ onScanned, onStart }: UseBarcodeCameraOptions) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const cameraRef = useRef<Camera | null>(null);
    const decoderRef = useRef<BarcodeDecoder | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** 시작·중지가 겹칠 때 늦게 끝난 쪽을 버리려고 센다 */
    const runRef = useRef(0);
    /** 지금 단계 — 비동기 흐름 안에서 최신 값을 읽으려고 따로 둔다 */
    const phaseRef = useRef<ScanPhase>("idle");

    const [phase, setPhaseState] = useState<ScanPhase>("idle");
    const [problem, setProblem] = useState<string | null>(null);
    const [controls, setControls] = useState<{ canTorch: boolean; zoomLevels: number[]; canRefocus: boolean }>({
        canTorch: false,
        zoomLevels: [1],
        canRefocus: false,
    });
    const [torch, setTorch] = useState(false);
    const [zoom, setZoom] = useState(1);
    const [focusRing, setFocusRing] = useState<FocusRing | null>(null);
    /** 어느 렌즈가 어떻게 열렸는지 — 개발자 메뉴를 연 기기에서만 채운다(#507) */
    const [lensNote, setLensNote] = useState<string | null>(null);
    /** 이번 스캔의 초점 도우미 — 초점을 다시 맞출 수 없는 카메라에서는 만들지 않는다 */
    const assistRef = useRef<FocusAssist | null>(null);
    const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const ringIdRef = useRef(0);

    const onScannedRef = useRef(onScanned);
    onScannedRef.current = onScanned;
    const onStartRef = useRef(onStart);
    onStartRef.current = onStart;

    const setPhase = useCallback((next: ScanPhase) => {
        phaseRef.current = next;
        setPhaseState(next);
    }, []);

    const stop = useCallback(() => {
        runRef.current += 1;
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = null;
        if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
        ringTimerRef.current = null;
        assistRef.current = null;
        setFocusRing(null);
        setLensNote(null);
        cameraRef.current?.stop();
        cameraRef.current = null;
        setTorch(false);
        setPhase("idle");
    }, [setPhase]);

    const start = useCallback(async () => {
        const video = videoRef.current;
        if (!video || phaseRef.current !== "idle") return;

        const run = (runRef.current += 1);
        onStartRef.current?.();
        setProblem(null);
        setPhase("starting");

        let camera: Camera;
        let choice: LensChoice;
        try {
            // 카메라와 해독기를 함께 준비한다. 해독기는 한 번 만들면 계속 쓴다
            const [opened, decoder] = await Promise.all([
                openScannerCamera(video),
                decoderRef.current ?? createBarcodeDecoder(),
            ]);
            camera = opened.camera;
            choice = opened.choice;
            decoderRef.current = decoder;
        } catch (error) {
            if (run !== runRef.current) return;
            setProblem(CAMERA_PROBLEM_MESSAGES[cameraProblem(error)]);
            setPhase("idle");
            return;
        }

        // 켜는 사이에 중지했거나 화면을 떠났다
        if (run !== runRef.current) {
            camera.stop();
            return;
        }

        cameraRef.current = camera;
        setLensNote(DEV_TOOLS_ALWAYS_ON || isDevToolsUnlocked() ? describeLensChoice(camera, choice) : null);
        assistRef.current = camera.canRefocus ? createFocusAssist(camera, Date.now()) : null;
        setControls({ canTorch: camera.canTorch, zoomLevels: camera.zoomLevels, canRefocus: camera.canRefocus });
        setZoom(camera.zoom);
        setPhase("scanning");

        const decoder = decoderRef.current;
        const canvas = (canvasRef.current ??= document.createElement("canvas"));
        const context = canvas.getContext("2d", { willReadFrequently: true });
        const confirm = createScanConfirmer();

        const tick = async () => {
            if (run !== runRef.current) return;

            // 한동안 읽히지 않으면 카메라에 초점을 다시 맞춰 달라고 한다(#507). 때가 아니면 아무 일도 없다
            assistRef.current?.tick(Date.now());

            if (context && decoder && video.readyState >= 2 && video.videoWidth > 0) {
                const area = guideSourceRect(
                    { width: video.videoWidth, height: video.videoHeight },
                    { width: video.clientWidth, height: video.clientHeight },
                    DECODE_AREA,
                );
                const scale = Math.min(1, MAX_DECODE_WIDTH / area.width);
                canvas.width = Math.round(area.width * scale);
                canvas.height = Math.round(area.height * scale);
                context.drawImage(video, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);

                let text: string | null = null;
                try {
                    text = await decoder.decode(canvas);
                } catch {
                    // 이번 장은 건너뛴다
                }
                if (run !== runRef.current) return;

                const confirmed = text ? confirm(text) : null;
                if (confirmed) {
                    navigator.vibrate?.(60);
                    stop();
                    onScannedRef.current(confirmed);
                    return;
                }
            }

            timerRef.current = setTimeout(() => void tick(), DECODE_INTERVAL_MS);
        };
        void tick();
    }, [setPhase, stop]);

    // 아래 effect 가 늘 최신 start 를 부르도록 담아 둔다
    const startRef = useRef(start);
    startRef.current = start;

    // 화면에 들어오면 바로 스캔을 켠다 — 이 화면에 온 이유가 스캔이라, 버튼을 한 번 더 누르게 하지 않는다.
    // 화면을 떠나거나 앱을 내리면 카메라를 끈다 — 켜 둔 채로 두면 배터리를 쓰고 카메라 표시등이 남는다.
    // 돌아왔을 때 다시 켜는 것은 버튼으로 한다.
    useEffect(() => {
        void startRef.current();

        const onHide = () => {
            if (document.hidden) stop();
        };
        document.addEventListener("visibilitychange", onHide);
        return () => {
            document.removeEventListener("visibilitychange", onHide);
            stop();
        };
    }, [stop]);

    const toggleTorch = useCallback(async () => {
        const next = !torch;
        if (await cameraRef.current?.setTorch(next)) setTorch(next);
    }, [torch]);

    const cycleZoom = useCallback(async () => {
        const levels = controls.zoomLevels;
        const next = levels[(levels.indexOf(zoom) + 1) % levels.length];
        if (await cameraRef.current?.setZoom(next)) setZoom(next);
    }, [controls.zoomLevels, zoom]);

    /**
     * 카메라 화면을 눌렀다 — 누른 자리(카메라 뷰의 왼쪽 위에서 잰 px)에 초점을 한 번 맞추고, 그 자리에 고리를 잠깐 보여 준다.
     * 초점을 다시 맞출 수 없는 카메라에서는 아무 일도 하지 않는다(고리도 없다).
     */
    const focusAt = useCallback((tap: { x: number; y: number }) => {
        const video = videoRef.current;
        const assist = assistRef.current;
        if (!video || !assist) return;

        const point = tapToFrame(
            tap,
            { width: video.clientWidth, height: video.clientHeight },
            { width: video.videoWidth, height: video.videoHeight },
        );
        assist.tap(point, Date.now());

        ringIdRef.current += 1;
        setFocusRing({ x: tap.x, y: tap.y, id: ringIdRef.current });
        if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
        ringTimerRef.current = setTimeout(() => setFocusRing(null), FOCUS_RING_MS);
    }, []);

    return {
        videoRef,
        phase,
        problem,
        controls,
        torch,
        zoom,
        focusRing,
        lensNote,
        start,
        stop,
        toggleTorch,
        cycleZoom,
        focusAt,
    };
}
