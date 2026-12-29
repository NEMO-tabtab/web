/*
 * 카메라가 알려 주는 것을 사람이 읽을 글로 바꾼다(#507) — 개발자 화면(/dev/camera)이 쓴다. 앱 동작에는 쓰지 않는다.
 *
 * 휴대폰마다 웹에서 보이는 카메라 기능이 달라서(어느 렌즈를 여는지, 초점·확대를 받아 주는지), 초점이 안 맞는다는
 * 이야기를 들어도 원인을 짐작하기 어렵다. 그래서 카메라가 말한 것 그대로와 앱이 요청한 것을 나란히 적는다.
 * 여기서는 읽은 값만 옮긴다 — "이 기기는 이래서 안 된다" 같은 판단은 하지 않는다.
 */

/** 렌즈 하나(영상 입력 하나) — 이름과 기기 번호 */
export interface LensEntry {
    deviceId: string;
    label: string;
}

export interface CameraSnapshot {
    /** 카메라 이름 (예: "camera2 0, facing back") */
    label: string;
    /** 영상 요소가 실제로 받은 그림 크기 */
    video: { width: number; height: number };
    /** `track.getSettings()` */
    settings: Record<string, unknown>;
    /** `track.getCapabilities()` — 기능을 알려 주지 않는 브라우저(아이폰 사파리 등)는 빈 객체 */
    capabilities: Record<string, unknown>;
    /** `getSupportedConstraints()` */
    supported: Record<string, unknown>;
    /** 이 기기가 알려 준 카메라 목록 — 권한을 받기 전에는 이름과 기기 번호가 비어 있다 */
    devices: LensEntry[];
    /** 지금 열려 있는 렌즈의 기기 번호. 알려 주지 않으면 비워 둔다 */
    activeDeviceId?: string;
    /** 스캐너가 이 기기에서 기억해 둔 렌즈(`lens.ts`). 없으면 null */
    remembered?: LensEntry | null;
    /** '주 카메라 우선'이 켜져 있는가(`PREFER_MAIN_CAMERA`) */
    preferMain?: boolean;
    userAgent: string;
    /** 브라우저가 알려 준 기기 모델·OS 버전. 알려 주지 않으면 비어 있다 */
    hints?: { model?: string; platformVersion?: string };
    /** 마지막으로 요청한 확대(처음에는 앱이 카메라를 열면서 요청한 값) — 실제 설정과 견준다 */
    requestedZoom?: number;
}

export interface ReportRow {
    label: string;
    value: string;
    /** 눈여겨볼 점. 없으면 비운다 */
    note?: string;
}

const UNKNOWN = "알려 주지 않음";

/** 기기 번호는 긴 해시라 앞 여섯 글자만 보여 준다. 모르면 "?" */
export const shortId = (deviceId: string) => (deviceId ? deviceId.slice(0, 6) : "?");

/** 이름만으로 뒷면 카메라인지 본다. 권한을 받기 전(이름이 빈 경우)이나 이름에 방향이 없으면 false */
export const isBackLabel = (label: string) => /back|rear|environment|후면/i.test(label);

const lensText = (lens: LensEntry) => `${lens.label || "(이름 없음)"} [${shortId(lens.deviceId)}]`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const toNumber = (value: unknown): number | null =>
    typeof value === "number" && Number.isFinite(value) ? value : null;

/** 소수는 두 자리까지만 */
const short = (value: number) => String(Math.round(value * 100) / 100);

function textList(value: unknown): string[] | null {
    return Array.isArray(value) && value.every((item) => typeof item === "string") ? (value as string[]) : null;
}

/** {min, max} 모양의 범위를 "1~8" 로. 모양이 아니면 null */
function rangeText(value: unknown): string | null {
    if (!isRecord(value)) return null;
    const min = toNumber(value.min);
    const max = toNumber(value.max);
    if (min === null || max === null) return null;
    return `${short(min)}~${short(max)}`;
}

function currentText(value: unknown): string {
    if (typeof value === "number" && Number.isFinite(value)) return short(value);
    if (typeof value === "string" && value) return value;
    return UNKNOWN;
}

export function describeCamera(snapshot: CameraSnapshot): ReportRow[] {
    const { settings, capabilities, supported } = snapshot;
    const rows: ReportRow[] = [];

    const backCount = snapshot.devices.filter((device) => isBackLabel(device.label)).length;
    rows.push({
        label: "렌즈",
        value: `${snapshot.label || "이름 없음"}${snapshot.activeDeviceId ? ` [${shortId(snapshot.activeDeviceId)}]` : ""}`,
        note: backCount > 1 ? `뒤쪽 카메라가 ${backCount}개라 앱이 어느 렌즈를 열었는지 이름으로 봐야 해요` : undefined,
    });
    rows.push({
        label: "카메라 목록",
        value:
            snapshot.devices.length > 0
                ? snapshot.devices
                      .map(
                          (device) =>
                              `${lensText(device)}${snapshot.activeDeviceId && device.deviceId === snapshot.activeDeviceId ? " ← 열림" : ""}`,
                      )
                      .join(" / ")
                : UNKNOWN,
    });
    if (snapshot.preferMain !== undefined) {
        rows.push({
            label: "주 카메라 우선",
            value: `${snapshot.preferMain ? "켜짐" : "꺼짐"} / 기억해 둔 렌즈: ${snapshot.remembered ? lensText(snapshot.remembered) : "없음"}`,
        });
    }

    const width = toNumber(settings.width);
    const height = toNumber(settings.height);
    const fps = toNumber(settings.frameRate);
    const shown = `${snapshot.video.width}×${snapshot.video.height}`;
    rows.push({
        label: "영상 크기",
        value:
            width !== null && height !== null
                ? `${shown} (카메라 설정 ${width}×${height}${fps !== null ? `, ${short(fps)}fps` : ""})`
                : shown,
    });

    const modes = textList(capabilities.focusMode);
    const canAuto = modes?.some((mode) => mode === "continuous" || mode === "single-shot") === true;
    rows.push({
        label: "초점 모드",
        value: `가능: ${modes && modes.length > 0 ? modes.join(", ") : UNKNOWN} / 지금: ${currentText(settings.focusMode)}`,
        note: canAuto ? undefined : "앱이 초점을 다시 맞춰 달라고 요청할 수 없는 카메라예요",
    });

    const distance = rangeText(capabilities.focusDistance);
    rows.push({
        label: "초점 거리(m)",
        value: `범위: ${distance ?? UNKNOWN} / 지금: ${currentText(settings.focusDistance)}`,
    });

    const zoom = rangeText(capabilities.zoom);
    const zoomNow = toNumber(settings.zoom);
    const requested = snapshot.requestedZoom;
    let zoomNote: string | undefined;
    if (!zoom) zoomNote = "확대를 알려 주지 않아서 앱의 '확대' 버튼이 안 보여요";
    else if (requested !== undefined && zoomNow !== null && Math.abs(zoomNow - requested) > 0.05) {
        zoomNote = `요청한 확대는 ${short(requested)}배인데 카메라 설정은 ${short(zoomNow)}배예요`;
    }
    rows.push({
        label: "확대(배)",
        value: `범위: ${zoom ?? UNKNOWN} / 지금: ${currentText(settings.zoom)}`,
        note: zoomNote,
    });

    rows.push({ label: "손전등", value: capabilities.torch === true ? "켤 수 있음" : UNKNOWN });
    rows.push({
        label: "누른 자리 짚기",
        value: supported.pointsOfInterest === true ? "브라우저가 지원한다고 알림" : UNKNOWN,
    });

    const model = snapshot.hints?.model;
    const version = snapshot.hints?.platformVersion;
    rows.push({
        label: "기기",
        value: model || version ? [model, version ? `OS ${version}` : null].filter(Boolean).join(", ") : UNKNOWN,
    });
    rows.push({ label: "브라우저", value: snapshot.userAgent || UNKNOWN });

    return rows;
}

/** 렌즈 하나를 열어 봤을 때의 값 — 렌즈를 바꿔 가며 견주려고 렌즈마다 한 줄로 남긴다 */
export interface LensRecord {
    label: string;
    shortId: string;
    size: string;
    focusModes: string;
    focusNow: string;
    focusDistance: string;
    zoom: string;
    zoomNow: string;
}

export function lensRecordFrom(snapshot: CameraSnapshot): LensRecord {
    const modes = textList(snapshot.capabilities.focusMode);
    return {
        label: snapshot.label || "이름 없음",
        shortId: shortId(snapshot.activeDeviceId ?? ""),
        size: `${snapshot.video.width}×${snapshot.video.height}`,
        focusModes: modes && modes.length > 0 ? modes.join(",") : UNKNOWN,
        focusNow: currentText(snapshot.settings.focusMode),
        focusDistance: rangeText(snapshot.capabilities.focusDistance) ?? UNKNOWN,
        zoom: rangeText(snapshot.capabilities.zoom) ?? UNKNOWN,
        zoomNow: currentText(snapshot.settings.zoom),
    };
}

/** 렌즈별 비교를 한 렌즈에 한 줄로. `best` 는 그 렌즈를 연 뒤의 선명도 최고(아직 못 쟀으면 없음) */
export function formatLensLine(record: LensRecord, best: number | undefined): string {
    return `${record.label} [${record.shortId}] ${record.size} | 초점 가능 ${record.focusModes}, 지금 ${record.focusNow} | 초점 거리 ${record.focusDistance} | 확대 ${record.zoom}, 지금 ${record.zoomNow} | 선명도 최고 ${best ?? "—"}`;
}

/** 사람이 복사해서 붙여 넣을 글. `lenses` 는 렌즈별 비교, `tests` 는 화면에서 눌러 본 것의 기록 */
export function formatReport(rows: ReportRow[], tests: string[] = [], lenses: string[] = []): string {
    const lines = rows.map((row) => `${row.label}: ${row.value}${row.note ? `  ← ${row.note}` : ""}`);
    if (lenses.length > 0) lines.push("", "렌즈별 비교", ...lenses.map((line) => `- ${line}`));
    if (tests.length > 0) lines.push("", "눌러 본 것", ...tests.map((line) => `- ${line}`));
    return lines.join("\n");
}

/**
 * 그림이 얼마나 또렷한지 점수로. 밝기 배열의 라플라시안(이웃 네 칸과의 차이) 분산이다 —
 * 초점이 맞아 막대 가장자리가 날카로울수록 크고, 흐릴수록 0에 가깝다.
 * 절대값에는 뜻이 없다(밝기·무늬마다 다르다). 같은 장면에서 초점이 달라질 때의 오르내림만 본다.
 */
export function sharpnessScore(luma: ArrayLike<number>, width: number, height: number): number {
    if (!(width >= 3 && height >= 3) || luma.length < width * height) return 0;

    let sum = 0;
    let sumSquares = 0;
    let count = 0;
    for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
            const at = y * width + x;
            const laplacian = 4 * luma[at] - luma[at - 1] - luma[at + 1] - luma[at - width] - luma[at + width];
            sum += laplacian;
            sumSquares += laplacian * laplacian;
            count += 1;
        }
    }
    const mean = sum / count;
    return Math.round(sumSquares / count - mean * mean);
}
