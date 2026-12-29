/*
 * 뒷면 카메라가 여럿인 휴대폰에서 어느 렌즈로 바코드를 찍을지 고른다(#507).
 *
 * 안드로이드 크롬은 뒷면 카메라를 렌즈마다 하나씩 보여 주고, 이름에 카메라 번호를 넣는다
 * (예: "camera2 0, facing back". 번호 없는 옛 방식은 "camera 0, facing back"). `facingMode: environment` 로만 열면
 * 어느 렌즈가 열릴지 앱이 정하지 못한다. 초점이 고정인 렌즈(초광각일 수 있다)가 열리면 가까이 댄 바코드의 초점이 맞지 않는다.
 * 그래서 번호가 붙은 이름이고 0 번이 아닌 렌즈가 열렸을 때만, 같은 형식의 0 번 뒷면 카메라로 한 번 다시 열어 본다.
 * 이름 모양이 다른 기기(아이폰의 "Back Camera", 데스크톱, 이름이 빈 경우)는 아무것도 하지 않는다.
 *
 * 근거가 가설 수준이다. 이름의 번호가 어느 렌즈인지 제조사 문서에서 찾지 못했고(삼성 개발자 포럼에도 "번호와 렌즈의 대응을
 * 적은 문서를 못 찾았다"는 글이 있다), 삼성 개발자 포럼에는 카메라를 기기 번호로 열면 초점·확대 설정이 듣지 않는다는 글도 있다.
 * 그래서 아래 상수 하나로 끌 수 있게 하고, 어느 렌즈가 열렸는지는 개발자 화면(/dev/camera)에서 값으로 본다.
 */

/** 켜면 '주 카메라 우선'을 시도한다. 문제가 생기면 false 로 바꿔 예전처럼 브라우저가 고르게 한다 */
export const PREFER_MAIN_CAMERA = true;

export interface LensDevice {
    deviceId: string;
    label: string;
}

export interface NumberedBack {
    /** "camera2"(새 방식)인가 "camera"(옛 방식)인가 */
    api: "camera" | "camera2";
    /** 카메라 번호 */
    id: number;
}

const NUMBERED_BACK = /^(camera2?)\s+(\d+),\s*facing\s+back\b/i;

/** "camera2 2, facing back" 같은 이름에서 번호를 읽는다. 그런 모양이 아니면 null */
export function parseNumberedBack(label: string): NumberedBack | null {
    const match = NUMBERED_BACK.exec(label.trim());
    if (!match) return null;
    return { api: match[1].toLowerCase() === "camera2" ? "camera2" : "camera", id: Number(match[2]) };
}

/** 번호가 붙은 뒷면 카메라인데 0 번이 아니다 — 주 카메라가 아닌 렌즈가 열렸을 수 있다 */
export function isNumberedBackButNotFirst(label: string): boolean {
    const parsed = parseNumberedBack(label);
    return parsed !== null && parsed.id !== 0;
}

/**
 * 열린 렌즈 대신 열어 볼 카메라를 고른다. 다시 열 필요가 없으면 null.
 * 열린 렌즈가 번호 붙은 뒷면 카메라이고 0 번이 아니며, 번호 붙은 뒷면 0 번 카메라가 목록에 있을 때만 그 카메라를 돌려준다.
 * 이름의 형식(camera / camera2)이 같은 0 번을 먼저 찾고, 없으면 다른 형식의 0 번을 쓴다.
 */
export function pickPreferredBackCamera(devices: readonly LensDevice[], activeLabel: string): LensDevice | null {
    const active = parseNumberedBack(activeLabel);
    if (!active || active.id === 0) return null;

    const firsts = devices.filter((device) => device.deviceId !== "" && parseNumberedBack(device.label)?.id === 0);
    if (firsts.length === 0) return null;
    return firsts.find((device) => parseNumberedBack(device.label)?.api === active.api) ?? firsts[0];
}

/* ---------- 한 번 고른 렌즈를 이 기기에서 기억한다 ----------
 * 기기마다 다른 값(렌즈 번호)이라 사용자의 기록 저장소(@/lib/db)나 백업에는 넣지 않고, 이 기기 브라우저의 localStorage 한 칸에만 둔다.
 * 지워지거나 값이 어긋나면(브라우저 데이터를 지우면 기기 번호가 바뀐다) 그냥 처음부터 다시 고른다.
 */

const STORAGE_KEY = "nemo:barcode-lens";

export interface StorageLike {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
}

function deviceStorage(): StorageLike | null {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        // 사생활 보호 모드 등 — 기억하지 못할 뿐 스캔은 그대로 된다
        return null;
    }
}

export function readRememberedLens(storage: StorageLike | null = deviceStorage()): LensDevice | null {
    try {
        const raw = storage?.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== "object" || parsed === null) return null;
        const { deviceId, label } = parsed as Record<string, unknown>;
        if (typeof deviceId !== "string" || deviceId === "" || typeof label !== "string") return null;
        return { deviceId, label };
    } catch {
        return null;
    }
}

export function rememberLens(lens: LensDevice, storage: StorageLike | null = deviceStorage()): void {
    try {
        storage?.setItem(STORAGE_KEY, JSON.stringify({ deviceId: lens.deviceId, label: lens.label }));
    } catch {
        // 저장하지 못하면 다음에 다시 고른다
    }
}

export function forgetLens(storage: StorageLike | null = deviceStorage()): void {
    try {
        storage?.removeItem(STORAGE_KEY);
    } catch {
        // 지울 것이 없다
    }
}
