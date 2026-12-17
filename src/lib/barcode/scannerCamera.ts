/*
 * 바코드 스캐너가 카메라를 여는 방법(#507).
 *
 * 기본은 예전과 같다 — 뒷면 카메라를 달라고만 해서 브라우저가 렌즈를 고르게 한다. 다만 안드로이드 크롬이 번호 붙은 이름의
 * 렌즈("camera2 2, facing back" 등)를 열었고 그 번호가 0 이 아니면, 0 번 뒷면 카메라로 한 번 다시 열어 본다(`lens.ts`).
 * 다시 열어 성공하면 그 렌즈를 이 기기에서 기억해 다음부터 바로 연다. 실패하면 처음 방식으로 되돌리고, 이 앱을 연 동안은 다시 시도하지 않는다.
 * 번호 붙은 이름이 아닌 기기(아이폰, 데스크톱 등)는 카메라 목록을 읽지도 않고 예전과 똑같이 한다.
 */

import { listVideoInputs, openCamera, type Camera } from "./camera";
import {
    PREFER_MAIN_CAMERA,
    forgetLens,
    isNumberedBackButNotFirst,
    pickPreferredBackCamera,
    readRememberedLens,
    rememberLens,
    type StorageLike,
} from "./lens";

/** 스캐너가 카메라를 어떻게 열었는가 */
export type LensChoice =
    /** 브라우저가 고른 렌즈 그대로 */
    | "default"
    /** 이 기기에서 전에 고른 렌즈로 바로 열었다 */
    | "remembered"
    /** 번호가 0 이 아닌 렌즈가 열려서 0 번 카메라로 바꿨다 */
    | "switched"
    /** 0 번 카메라로 바꾸려다 못 해서 처음 방식으로 되돌렸다 */
    | "switch-failed";

export interface ScannerCamera {
    camera: Camera;
    choice: LensChoice;
}

const CHOICE_TEXT: Record<LensChoice, string> = {
    default: "브라우저가 고름",
    remembered: "기억해 둔 렌즈",
    switched: "주 카메라로 바꿈",
    "switch-failed": "바꾸지 못해 처음 방식",
};

/** 개발자 메뉴를 연 기기의 스캔 화면에 적는 한 줄 — 어느 렌즈가 어떻게 열렸는지 */
export function describeLensChoice(camera: Pick<Camera, "label">, choice: LensChoice): string {
    return `${camera.label || "이름 없는 렌즈"} · ${CHOICE_TEXT[choice]}`;
}

export interface ScannerCameraOptions {
    /** 주 카메라 우선을 쓸지. 주지 않으면 `PREFER_MAIN_CAMERA` */
    preferMain?: boolean;
    /** 렌즈를 기억할 곳. 주지 않으면 이 기기 브라우저의 localStorage, null 이면 기억하지 않는다 */
    storage?: StorageLike | null;
    /** 앞서 연 카메라를 끈 뒤 다음 렌즈를 열기 전에 기다리는 시간(ms). 휴대폰은 카메라를 놓는 데 시간이 걸린다 */
    releaseMs?: number;
}

const RELEASE_MS = 200;

/** 0 번으로 바꾸려다 실패했다. 이 앱을 연 동안은 다시 시도하지 않는다 */
let switchFailedThisSession = false;

/** 시험에서 앱을 새로 연 것처럼 되돌린다 */
export function resetScannerCameraSession(): void {
    switchFailedThisSession = false;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 카메라 권한이 막혔다 — 렌즈 탓이 아니라서 다른 렌즈로 바꿔 열어도 소용없다 */
function isPermissionError(error: unknown): boolean {
    const name = error instanceof Error ? error.name : "";
    return name === "NotAllowedError" || name === "SecurityError";
}

export async function openScannerCamera(
    video: HTMLVideoElement,
    options: ScannerCameraOptions = {},
): Promise<ScannerCamera> {
    if (!(options.preferMain ?? PREFER_MAIN_CAMERA)) return { camera: await openCamera(video), choice: "default" };

    const releaseMs = options.releaseMs ?? RELEASE_MS;

    // 이 기기에서 전에 고른 렌즈가 있으면 바로 그 렌즈로 연다
    const remembered = readRememberedLens(options.storage);
    if (remembered) {
        try {
            const camera = await openCamera(video, { deviceId: remembered.deviceId });
            // 기기 번호가 다른 렌즈를 가리키게 됐으면(이름이 달라졌다) 기억을 버리고 처음부터 다시 고른다
            if (camera.label === "" || camera.label === remembered.label) return { camera, choice: "remembered" };
            camera.stop();
        } catch (error) {
            if (isPermissionError(error)) throw error;
        }
        forgetLens(options.storage);
        await wait(releaseMs);
    }

    const first = await openCamera(video);
    // 번호 붙은 이름이 아니거나 이미 0 번이면 예전과 똑같이 한다 — 카메라 목록을 읽지도 않는다
    if (switchFailedThisSession || !isNumberedBackButNotFirst(first.label)) return { camera: first, choice: "default" };

    const pick = pickPreferredBackCamera(await listVideoInputs(), first.label);
    if (!pick) return { camera: first, choice: "default" };

    first.stop();
    await wait(releaseMs);
    try {
        const main = await openCamera(video, { deviceId: pick.deviceId });
        rememberLens({ deviceId: pick.deviceId, label: main.label || pick.label }, options.storage);
        return { camera: main, choice: "switched" };
    } catch (error) {
        if (isPermissionError(error)) throw error;
        switchFailedThisSession = true;
        await wait(releaseMs);
        return { camera: await openCamera(video), choice: "switch-failed" };
    }
}
