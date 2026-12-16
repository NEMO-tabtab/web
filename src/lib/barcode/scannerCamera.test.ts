import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StorageLike } from "./lens";
import { openScannerCamera, resetScannerCameraSession } from "./scannerCamera";

/*
 * 진짜 카메라 없이, 렌즈 이름이 붙은 가짜 카메라 여러 대로 '주 카메라 우선' 흐름을 본다(#507).
 * 요청이 알맞게 나가고 실패해도 예전처럼 열리는지를 보는 것이고, 실제 휴대폰에서 어느 렌즈가 열리는지는 알려 주지 않는다.
 */

interface Lens {
    deviceId: string;
    label: string;
}

const S22: Lens[] = [
    { deviceId: "id-0", label: "camera2 0, facing back" },
    { deviceId: "id-1", label: "camera2 1, facing front" },
    { deviceId: "id-2", label: "camera2 2, facing back" },
    { deviceId: "id-3", label: "camera2 3, facing back" },
    { deviceId: "id-4", label: "camera2 4, facing front" },
];

interface Setup {
    lenses: Lens[];
    /** 렌즈를 정하지 않고 열었을 때 열리는 렌즈의 기기 번호. 이름이 비어 있는 기기를 흉내 내려면 undefined */
    defaultId?: string;
    /** 이 기기 번호로 열기를 거절한다(이름을 돌려준다) */
    rejectById?: Record<string, string>;
    /** 렌즈를 정하지 않은 열기를 이 횟수째부터 거절한다 */
    rejectDefaultAfter?: number;
}

function setup({ lenses, defaultId, rejectById = {}, rejectDefaultAfter }: Setup) {
    const tracks: { label: string; stop: ReturnType<typeof vi.fn> }[] = [];
    let defaultOpens = 0;

    const getUserMedia = vi.fn(async (constraints: { video: { deviceId?: { exact: string } } }) => {
        const exact = constraints.video.deviceId?.exact;
        let lens: Lens | undefined;
        if (exact) {
            if (rejectById[exact]) {
                const error = new Error("rejected");
                error.name = rejectById[exact];
                throw error;
            }
            lens = lenses.find((each) => each.deviceId === exact);
            if (!lens) {
                const error = new Error("no such device");
                error.name = "OverconstrainedError";
                throw error;
            }
        } else {
            defaultOpens += 1;
            if (rejectDefaultAfter !== undefined && defaultOpens >= rejectDefaultAfter) throw new Error("busy");
            lens = lenses.find((each) => each.deviceId === defaultId);
        }
        const track = {
            label: lens?.label ?? "",
            getSettings: () => ({ deviceId: lens?.deviceId ?? "" }),
            getCapabilities: () => ({}),
            applyConstraints: vi.fn(async () => {}),
            stop: vi.fn(),
        };
        tracks.push(track);
        return { getVideoTracks: () => [track], getTracks: () => [track] };
    });
    const enumerateDevices = vi.fn(async () => lenses.map((lens) => ({ kind: "videoinput", ...lens })));
    vi.stubGlobal("navigator", {
        mediaDevices: { getUserMedia, enumerateDevices, getSupportedConstraints: () => ({}) },
    });
    const video = { muted: false, playsInline: false, srcObject: null as unknown, play: vi.fn(async () => {}) };
    return { video: video as unknown as HTMLVideoElement, getUserMedia, enumerateDevices, tracks };
}

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
    const data = { ...initial };
    return {
        data,
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => {
            data[key] = value;
        },
        removeItem: (key) => {
            delete data[key];
        },
    };
}

const KEY = "nemo:barcode-lens";
const options = (storage: StorageLike | null) => ({ storage, releaseMs: 0 });

beforeEach(() => resetScannerCameraSession());
afterEach(() => vi.unstubAllGlobals());

describe("주 카메라 우선으로 카메라 열기", () => {
    it("이미 0번이 열렸으면 목록을 읽지도 않고 그대로 쓴다", async () => {
        const { video, getUserMedia, enumerateDevices } = setup({ lenses: S22, defaultId: "id-0" });
        const storage = memoryStorage();
        const { camera, choice } = await openScannerCamera(video, options(storage));

        expect(choice).toBe("default");
        expect(camera.label).toBe("camera2 0, facing back");
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(enumerateDevices).not.toHaveBeenCalled();
        expect(storage.data).toEqual({});
    });

    it("2번 렌즈가 열렸으면 앞 카메라를 끄고 0번을 기기 번호로 다시 열어 기억한다", async () => {
        const { video, getUserMedia, tracks } = setup({ lenses: S22, defaultId: "id-2" });
        const storage = memoryStorage();
        const { camera, choice } = await openScannerCamera(video, options(storage));

        expect(choice).toBe("switched");
        expect(camera.label).toBe("camera2 0, facing back");
        expect(camera.deviceId).toBe("id-0");
        expect(getUserMedia).toHaveBeenCalledTimes(2);
        // 앞서 연 2번 렌즈는 꺼졌다
        expect(tracks[0].label).toBe("camera2 2, facing back");
        expect(tracks[0].stop).toHaveBeenCalled();
        expect(tracks[1].stop).not.toHaveBeenCalled();
        // 다시 열 때: 기기 번호를 정하고 나머지 제약은 같다
        expect(getUserMedia.mock.calls[1][0]).toEqual({
            audio: false,
            video: {
                deviceId: { exact: "id-0" },
                facingMode: { ideal: "environment" },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
            },
        });
        expect(getUserMedia.mock.calls[0][0].video).toEqual({
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
        });
        expect(JSON.parse(storage.data[KEY])).toEqual({ deviceId: "id-0", label: "camera2 0, facing back" });
    });

    it("기억해 둔 렌즈가 있으면 처음부터 그 렌즈로 한 번에 연다", async () => {
        const { video, getUserMedia, enumerateDevices } = setup({ lenses: S22, defaultId: "id-2" });
        const storage = memoryStorage({ [KEY]: JSON.stringify({ deviceId: "id-0", label: "camera2 0, facing back" }) });
        const { camera, choice } = await openScannerCamera(video, options(storage));

        expect(choice).toBe("remembered");
        expect(camera.deviceId).toBe("id-0");
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(getUserMedia.mock.calls[0][0].video.deviceId).toEqual({ exact: "id-0" });
        expect(enumerateDevices).not.toHaveBeenCalled();
    });

    it("0번으로 다시 열기가 실패하면 처음 방식으로 되돌리고 기억하지 않으며, 이 앱을 연 동안 다시 시도하지 않는다", async () => {
        const { video, getUserMedia } = setup({
            lenses: S22,
            defaultId: "id-2",
            rejectById: { "id-0": "NotReadableError" },
        });
        const storage = memoryStorage();

        const first = await openScannerCamera(video, options(storage));
        expect(first.choice).toBe("switch-failed");
        expect(first.camera.label).toBe("camera2 2, facing back");
        // 처음 열기 → 0번 시도(실패) → 처음 방식으로 다시 열기
        expect(getUserMedia).toHaveBeenCalledTimes(3);
        expect(storage.data).toEqual({});

        getUserMedia.mockClear();
        const second = await openScannerCamera(video, options(storage));
        expect(second.choice).toBe("default");
        expect(getUserMedia).toHaveBeenCalledTimes(1);
    });

    it("기억해 둔 렌즈를 못 열면 기억을 지우고 처음부터 다시 고른다", async () => {
        const { video } = setup({ lenses: S22, defaultId: "id-0" });
        const storage = memoryStorage({ [KEY]: JSON.stringify({ deviceId: "gone", label: "camera2 0, facing back" }) });
        const { choice, camera } = await openScannerCamera(video, options(storage));

        expect(choice).toBe("default");
        expect(camera.label).toBe("camera2 0, facing back");
        expect(storage.data).toEqual({});
    });

    it("기억해 둔 기기 번호가 다른 렌즈를 가리키면(이름이 다르면) 기억을 지우고 처음부터 다시 고른다", async () => {
        const { video, tracks } = setup({ lenses: S22, defaultId: "id-0" });
        // 기억한 이름은 0번인데 그 기기 번호로 열어 보니 3번 렌즈다
        const storage = memoryStorage({ [KEY]: JSON.stringify({ deviceId: "id-3", label: "camera2 0, facing back" }) });
        const { choice, camera } = await openScannerCamera(video, options(storage));

        expect(choice).toBe("default");
        expect(camera.label).toBe("camera2 0, facing back");
        expect(tracks[0].label).toBe("camera2 3, facing back");
        expect(tracks[0].stop).toHaveBeenCalled();
        expect(storage.data).toEqual({});
    });

    it("카메라 권한이 막혀 있으면 렌즈를 바꾸지 않고 그대로 던지며, 기억은 지우지 않는다", async () => {
        const { video } = setup({ lenses: S22, defaultId: "id-2", rejectById: { "id-0": "NotAllowedError" } });
        const storage = memoryStorage({ [KEY]: JSON.stringify({ deviceId: "id-0", label: "camera2 0, facing back" }) });

        await expect(openScannerCamera(video, options(storage))).rejects.toMatchObject({ name: "NotAllowedError" });
        expect(storage.data[KEY]).toBeDefined();
    });

    it("처음 방식으로 되돌리는 열기까지 실패하면 그 오류를 던진다", async () => {
        const { video } = setup({
            lenses: S22,
            defaultId: "id-2",
            rejectById: { "id-0": "NotReadableError" },
            rejectDefaultAfter: 2,
        });
        await expect(openScannerCamera(video, options(memoryStorage()))).rejects.toThrow("busy");
    });

    it("뒷면이 하나뿐인 기기는 목록을 읽어도 바꾸지 않는다", async () => {
        const lenses: Lens[] = [
            { deviceId: "a", label: "camera2 0, facing back" },
            { deviceId: "b", label: "camera2 1, facing front" },
        ];
        const { video, getUserMedia } = setup({ lenses, defaultId: "a" });
        const { choice } = await openScannerCamera(video, options(memoryStorage()));
        expect(choice).toBe("default");
        expect(getUserMedia).toHaveBeenCalledTimes(1);
    });

    it("열린 렌즈가 0번이 아닌데 목록에 0번 뒷면이 없으면 바꾸지 않는다", async () => {
        const lenses: Lens[] = [
            { deviceId: "b", label: "camera2 1, facing front" },
            { deviceId: "c", label: "camera2 2, facing back" },
        ];
        const { video, getUserMedia, enumerateDevices } = setup({ lenses, defaultId: "c" });
        const { choice, camera } = await openScannerCamera(video, options(memoryStorage()));
        expect(choice).toBe("default");
        expect(camera.label).toBe("camera2 2, facing back");
        expect(enumerateDevices).toHaveBeenCalledTimes(1);
        expect(getUserMedia).toHaveBeenCalledTimes(1);
    });

    it("옛 방식 이름('camera 2, facing back')이 열려도 0번 뒷면으로 바꾼다", async () => {
        const lenses: Lens[] = [
            { deviceId: "z", label: "camera2 0, facing back" },
            { deviceId: "u", label: "camera 2, facing back" },
        ];
        const { video } = setup({ lenses, defaultId: "u" });
        const { choice, camera } = await openScannerCamera(video, options(memoryStorage()));
        expect(choice).toBe("switched");
        expect(camera.deviceId).toBe("z");
    });
});

describe("이름 모양이 다른 기기는 예전과 똑같이 연다", () => {
    const cases: Record<string, Lens[]> = {
        "아이폰식 이름": [
            { deviceId: "a", label: "Back Camera" },
            { deviceId: "b", label: "Front Camera" },
            { deviceId: "c", label: "Back Ultra Wide Camera" },
        ],
        "데스크톱·가짜 카메라 이름": [
            { deviceId: "a", label: "fake_device_0" },
            { deviceId: "b", label: "fake_device_1" },
        ],
        "숫자 없는 뒷면 이름": [{ deviceId: "a", label: "camera, facing back" }],
        "이름이 빈 경우": [
            { deviceId: "a", label: "" },
            { deviceId: "b", label: "" },
        ],
    };

    for (const [name, lenses] of Object.entries(cases)) {
        it(`${name}: 목록도 읽지 않고 한 번만 열며 아무것도 기억하지 않는다`, async () => {
            const { video, getUserMedia, enumerateDevices } = setup({ lenses, defaultId: lenses[0].deviceId });
            const storage = memoryStorage();
            const { choice, camera } = await openScannerCamera(video, options(storage));

            expect(choice).toBe("default");
            expect(camera.label).toBe(lenses[0].label);
            expect(getUserMedia).toHaveBeenCalledTimes(1);
            expect(enumerateDevices).not.toHaveBeenCalled();
            expect(storage.data).toEqual({});
        });
    }

    it("꺼 두면(preferMain false) 기억해 둔 렌즈가 있어도 무시하고 한 번만 연다", async () => {
        const { video, getUserMedia, enumerateDevices } = setup({ lenses: S22, defaultId: "id-2" });
        const storage = memoryStorage({ [KEY]: JSON.stringify({ deviceId: "id-0", label: "camera2 0, facing back" }) });
        const { choice, camera } = await openScannerCamera(video, { ...options(storage), preferMain: false });

        expect(choice).toBe("default");
        expect(camera.label).toBe("camera2 2, facing back");
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(enumerateDevices).not.toHaveBeenCalled();
        expect(storage.data[KEY]).toBeDefined();
    });
});
