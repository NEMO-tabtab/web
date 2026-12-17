/*
 * 바코드를 읽기 좋게 카메라를 연다.
 *
 * 해상도를 정하지 않으면 브라우저는 보통 640×480 으로 연다. 막대가 뭉개져서 휴대폰을 바짝 대야 읽히는데,
 * 그러면 카메라의 최소 초점 거리 안으로 들어가 초점이 안 맞는다. 그래서:
 * - 높은 해상도로 열고
 * - 연속 초점을 켜고
 * - 확대를 걸어, 휴대폰을 떼고도(초점이 맞는 거리에서) 바코드가 크게 찍히게 한다
 *
 * 영상 모드의 연속 초점은 휴대폰에 따라 느리게 움직이거나 초점을 잡았다 놓기를 되풀이한다(#507).
 * 그래서 카메라에 "초점을 한 번 다시 맞춰 달라"고 요청하는 길(`refocus`, `focusAt`)을 둔다.
 * 요청은 부탁일 뿐이라 카메라가 따르지 않을 수도 있다 — 그 기기에서는 아무 일도 일어나지 않는다.
 */

import type { FocusPoint } from "./focus";

/** 표준 타입에 아직 없는 카메라 기능들 */
interface CameraCapabilities extends MediaTrackCapabilities {
    focusMode?: string[];
    torch?: boolean;
    zoom?: { min: number; max: number; step?: number };
}
type CameraConstraint = MediaTrackConstraintSet & {
    focusMode?: string;
    torch?: boolean;
    zoom?: number;
    /** 초점을 맞출 자리 — 영상 원본의 0~1 좌표 */
    pointsOfInterest?: FocusPoint[];
};

export interface Camera {
    /** 열린 렌즈의 이름(예: "camera2 0, facing back"). 알려 주지 않으면 빈 글자 */
    label: string;
    /** 열린 렌즈의 기기 번호. 알려 주지 않으면 빈 글자 */
    deviceId: string;
    /** 손전등을 켤 수 있는 기기인가 */
    canTorch: boolean;
    /** 확대 단계 — 확대를 못 하는 기기면 [1] 하나뿐이다 */
    zoomLevels: number[];
    /** 처음 걸어 둔 확대 */
    zoom: number;
    /** 초점을 한 번 다시 맞춰 달라고 요청할 수 있는 기기인가 */
    canRefocus: boolean;
    setTorch: (on: boolean) => Promise<boolean>;
    setZoom: (level: number) => Promise<boolean>;
    /** 초점을 한 번 다시 맞춘다. 요청할 수 없는 기기나 꺼진 카메라는 아무것도 하지 않고 false */
    refocus: () => Promise<boolean>;
    /** 영상의 한 곳(0~1)에 초점을 맞춘다. 그 자리를 짚지 못하는 기기는 그냥 다시 맞춘다 */
    focusAt: (point: FocusPoint) => Promise<boolean>;
    stop: () => void;
}

export interface OpenCameraOptions {
    /** 이 렌즈(기기 번호)로 연다. 주지 않으면 브라우저가 뒷면 카메라 가운데 하나를 고른다(#507) */
    deviceId?: string;
}

const PREFERRED_ZOOM = 2;
/** 초점을 한 번 맞추는 데 주는 시간(ms). 그 뒤에 '계속 초점 맞추기'로 돌아간다 */
const FOCUS_SETTLE_MS = 600;
/** 계속 맞추기로 돌아갈 때 초점 자리를 한가운데로 되돌린다 — 바코드 안내 사각형이 한가운데에 있다 */
const CENTER: FocusPoint = { x: 0.5, y: 0.5 };

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function unsupported(): Error {
    const error = new Error("camera unsupported");
    error.name = "CameraUnsupportedError";
    return error;
}

export async function openCamera(video: HTMLVideoElement, options: OpenCameraOptions = {}): Promise<Camera> {
    // http 주소이거나 오래된 브라우저면 mediaDevices 자체가 없다
    if (!navigator.mediaDevices?.getUserMedia) throw unsupported();

    const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
            // 렌즈를 정해 주면 그 렌즈로만 연다(없거나 못 열면 거절된다). 나머지 제약은 같다
            ...(options.deviceId ? { deviceId: { exact: options.deviceId } } : {}),
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
        },
    });
    const track = stream.getVideoTracks()[0];

    const apply = async (constraint: CameraConstraint): Promise<boolean> => {
        try {
            await track.applyConstraints({ advanced: [constraint] });
            return true;
        } catch {
            return false;
        }
    };

    /** 끈 카메라에는 초점을 요청하지 않는다 */
    let stopped = false;

    const stop = () => {
        stopped = true;
        for (const each of stream.getTracks()) each.stop();
        // 같은 영상 요소에 더 새로 연 카메라가 붙어 있으면 건드리지 않는다 — 먼저 연 쪽을 늦게 끄면서 새 영상을 떼지 않게
        if (video.srcObject === stream) video.srcObject = null;
    };

    try {
        // iOS 는 이 속성들이 없으면 전체 화면 재생으로 넘어가거나 재생을 막는다
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        await video.play();
    } catch (error) {
        stop();
        throw error;
    }

    const capabilities: CameraCapabilities = track.getCapabilities?.() ?? {};

    const focusModes = capabilities.focusMode ?? [];
    const canContinuous = focusModes.includes("continuous");
    const canSingleShot = focusModes.includes("single-shot");
    // 누른 자리를 알려 주는 것은 브라우저가 따로 지원한다고 할 때만 쓴다
    const supported = navigator.mediaDevices.getSupportedConstraints?.() as
        | (MediaTrackSupportedConstraints & { pointsOfInterest?: boolean })
        | undefined;
    const canAim = supported?.pointsOfInterest === true;

    if (canContinuous) await apply({ focusMode: "continuous" });

    /** 가장 나중에 시작한 초점 맞추기의 번호. 먼저 시작한 쪽이 늦게 끝나며 '계속 맞추기'로 돌려놓지 않게 한다 */
    let focusRun = 0;

    const refocus = async (point?: FocusPoint): Promise<boolean> => {
        if (!canSingleShot || stopped) return false;
        const run = (focusRun += 1);
        const aimed = point !== undefined && canAim;

        const started = await apply(
            aimed ? { focusMode: "single-shot", pointsOfInterest: [point] } : { focusMode: "single-shot" },
        );
        if (!started) return false;

        await wait(FOCUS_SETTLE_MS);
        // 그사이 더 새로 맞추기를 시작했거나 카메라를 껐으면 건드리지 않는다
        if (run !== focusRun || stopped) return true;

        if (canContinuous) {
            await apply(aimed ? { focusMode: "continuous", pointsOfInterest: [CENTER] } : { focusMode: "continuous" });
        }
        return true;
    };

    let zoomLevels = [1];
    let zoom = 1;
    const range = capabilities.zoom;
    if (range && range.max > range.min) {
        const levels = [1, PREFERRED_ZOOM, 3].filter((level) => level >= range.min && level <= range.max);
        if (levels.length > 1) {
            zoomLevels = levels;
            const wanted = levels.includes(PREFERRED_ZOOM) ? PREFERRED_ZOOM : levels[0];
            if (await apply({ zoom: wanted })) zoom = wanted;
        }
    }

    return {
        label: track.label ?? "",
        deviceId: track.getSettings?.().deviceId ?? "",
        canTorch: capabilities.torch === true,
        zoomLevels,
        zoom,
        canRefocus: canSingleShot,
        setTorch: (on) => apply({ torch: on }),
        setZoom: (level) => apply({ zoom: level }),
        refocus: () => refocus(),
        focusAt: (point) => refocus(point),
        stop,
    };
}

/**
 * 이 기기의 카메라(영상 입력) 목록. 카메라 권한을 받기 전에는 이름과 기기 번호가 비어 있으니, 한 번 연 뒤에 부른다.
 * 읽지 못하면 빈 목록.
 */
export async function listVideoInputs(): Promise<{ deviceId: string; label: string }[]> {
    try {
        const all = await navigator.mediaDevices.enumerateDevices();
        return all
            .filter((device) => device.kind === "videoinput")
            .map((device) => ({ deviceId: device.deviceId, label: device.label }));
    } catch {
        return [];
    }
}
