/**
 * 앱 안 카메라 시험(#326)의 작은 도구들. 시험이 끝나면 앱 화면의 카메라 부품으로 옮기거나 함께 지운다.
 */

/** 카메라를 열 때 나는 오류를 사용자가 알아볼 말로 바꾼다. 오류 이름은 브라우저가 정한 것이다 */
export function describeCameraError(error: unknown): string {
    const name =
        error instanceof Error || (typeof DOMException !== "undefined" && error instanceof DOMException)
            ? error.name
            : "";
    switch (name) {
        case "NotAllowedError":
        case "PermissionDeniedError":
            return "카메라 사용을 허락하지 않았어요. 브라우저나 앱 설정에서 카메라를 허락해 주세요.";
        case "NotFoundError":
        case "DevicesNotFoundError":
            return "쓸 수 있는 카메라를 찾지 못했어요.";
        case "NotReadableError":
        case "TrackStartError":
            return "다른 앱이 카메라를 쓰고 있어서 열지 못했어요.";
        case "OverconstrainedError":
            return "요청한 화질을 낼 수 있는 카메라가 없어요.";
        case "SecurityError":
            return "안전한 주소(https)에서만 카메라를 열 수 있어요.";
        case "AbortError":
            return "카메라를 여는 도중에 멈췄어요. 다시 해 보세요.";
        default:
            return "카메라를 열지 못했어요.";
    }
}

/** 바이트를 사람이 읽는 크기로 */
export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

export interface Shot {
    id: string;
    blob: Blob;
    url: string;
    width: number;
    height: number;
    /** 셔터를 누르고 JPEG 가 만들어질 때까지(ms) */
    ms: number;
}

/** 찍은 사진들의 합계. 연속으로 찍어도 메모리와 속도가 버티는지 보려는 것이다 */
export function summarizeShots(shots: readonly Shot[]): { count: number; bytes: number; avgMs: number | null } {
    const bytes = shots.reduce((sum, shot) => sum + shot.blob.size, 0);
    const avgMs = shots.length > 0 ? Math.round(shots.reduce((sum, shot) => sum + shot.ms, 0) / shots.length) : null;
    return { count: shots.length, bytes, avgMs };
}
