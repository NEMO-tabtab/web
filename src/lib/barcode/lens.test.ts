import { describe, expect, it } from "vitest";

import {
    forgetLens,
    isNumberedBackButNotFirst,
    parseNumberedBack,
    pickPreferredBackCamera,
    readRememberedLens,
    rememberLens,
    type LensDevice,
    type StorageLike,
} from "./lens";

const dev = (deviceId: string, label: string): LensDevice => ({ deviceId, label });

/** 갤럭시 S22처럼 뒷면 셋(0 주·2·3)과 앞면 둘이 번호 붙은 이름으로 보이는 기기 */
const S22: LensDevice[] = [
    dev("id-0", "camera2 0, facing back"),
    dev("id-1", "camera2 1, facing front"),
    dev("id-2", "camera2 2, facing back"),
    dev("id-3", "camera2 3, facing back"),
    dev("id-4", "camera2 4, facing front"),
];

describe("이름에서 카메라 번호 읽기", () => {
    it("번호 붙은 뒷면 카메라 이름을 읽는다(camera2 와 옛 방식 camera 모두)", () => {
        expect(parseNumberedBack("camera2 2, facing back")).toEqual({ api: "camera2", id: 2 });
        expect(parseNumberedBack("camera 2, facing back")).toEqual({ api: "camera", id: 2 });
        expect(parseNumberedBack("Camera2 10, Facing Back")).toEqual({ api: "camera2", id: 10 });
        expect(parseNumberedBack("  camera2 0, facing back, orientation 90 ")).toEqual({ api: "camera2", id: 0 });
    });

    it("앞면이거나 모양이 다른 이름은 읽지 않는다", () => {
        for (const label of [
            "camera2 1, facing front",
            "Back Camera",
            "Back Dual Wide Camera",
            "FaceTime HD Camera",
            "fake_device_0",
            "camera2, facing back",
            "camera2 x, facing back",
            "",
        ]) {
            expect(parseNumberedBack(label)).toBeNull();
        }
    });

    it("0 번이 아닌 번호 붙은 뒷면 카메라만 '주 카메라가 아닐 수 있다'고 본다", () => {
        expect(isNumberedBackButNotFirst("camera2 2, facing back")).toBe(true);
        expect(isNumberedBackButNotFirst("camera 3, facing back")).toBe(true);
        expect(isNumberedBackButNotFirst("camera2 0, facing back")).toBe(false);
        expect(isNumberedBackButNotFirst("camera2 1, facing front")).toBe(false);
        expect(isNumberedBackButNotFirst("Back Camera")).toBe(false);
        expect(isNumberedBackButNotFirst("")).toBe(false);
    });
});

describe("주 카메라 고르기", () => {
    it("S22처럼 2번이나 3번 렌즈가 열렸으면 같은 형식의 0번 뒷면 카메라를 돌려준다", () => {
        expect(pickPreferredBackCamera(S22, "camera2 2, facing back")).toEqual(dev("id-0", "camera2 0, facing back"));
        expect(pickPreferredBackCamera(S22, "camera2 3, facing back")).toEqual(dev("id-0", "camera2 0, facing back"));
    });

    it("이미 0번이 열려 있으면 아무것도 하지 않는다", () => {
        expect(pickPreferredBackCamera(S22, "camera2 0, facing back")).toBeNull();
    });

    it("뒷면이 하나뿐이면(0번 하나) 아무것도 하지 않는다", () => {
        const single = [dev("a", "camera2 0, facing back"), dev("b", "camera2 1, facing front")];
        expect(pickPreferredBackCamera(single, "camera2 0, facing back")).toBeNull();
        // 열린 것이 0번이 아닌데 목록에 0번 뒷면이 없다 — 바꿀 곳이 없다
        const noFirst = [dev("b", "camera2 1, facing front"), dev("c", "camera2 2, facing back")];
        expect(pickPreferredBackCamera(noFirst, "camera2 2, facing back")).toBeNull();
    });

    it("앞면 0번은 주 카메라로 치지 않는다", () => {
        const frontZero = [dev("a", "camera2 0, facing front"), dev("c", "camera2 2, facing back")];
        expect(pickPreferredBackCamera(frontZero, "camera2 2, facing back")).toBeNull();
    });

    it("아이폰식 이름이나 숫자 없는 이름, 빈 이름은 건드리지 않는다", () => {
        const iphone = [dev("a", "Back Camera"), dev("b", "Front Camera"), dev("c", "Back Ultra Wide Camera")];
        expect(pickPreferredBackCamera(iphone, "Back Ultra Wide Camera")).toBeNull();
        expect(pickPreferredBackCamera(iphone, "Back Camera")).toBeNull();
        expect(pickPreferredBackCamera(S22, "")).toBeNull();
        expect(pickPreferredBackCamera(S22, "fake_device_1")).toBeNull();
        expect(pickPreferredBackCamera([dev("", ""), dev("", "")], "camera2 2, facing back")).toBeNull();
        expect(pickPreferredBackCamera([], "camera2 2, facing back")).toBeNull();
    });

    it("기기 번호를 모르는 항목(권한 전)은 고르지 않는다", () => {
        const hidden = [dev("", "camera2 0, facing back"), dev("c", "camera2 2, facing back")];
        expect(pickPreferredBackCamera(hidden, "camera2 2, facing back")).toBeNull();
    });

    it("열린 것이 옛 방식 이름이어도 새 방식 0번을 쓴다(같은 형식이 없을 때)", () => {
        const mixed = [dev("m", "camera2 0, facing back"), dev("u", "camera 2, facing back")];
        expect(pickPreferredBackCamera(mixed, "camera 2, facing back")).toEqual(dev("m", "camera2 0, facing back"));
    });

    it("0번이 두 가지 형식으로 있으면 열린 렌즈와 같은 형식을 먼저 쓴다", () => {
        const both = [
            dev("n", "camera2 0, facing back"),
            dev("o", "camera 0, facing back"),
            dev("x", "camera 2, facing back"),
        ];
        expect(pickPreferredBackCamera(both, "camera 2, facing back")).toEqual(dev("o", "camera 0, facing back"));
        expect(pickPreferredBackCamera(both, "camera2 2, facing back")).toEqual(dev("n", "camera2 0, facing back"));
    });
});

/** 메모리에만 있는 저장소 */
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

describe("고른 렌즈 기억하기", () => {
    it("기억한 것을 그대로 읽고, 지우면 없어진다", () => {
        const storage = memoryStorage();
        expect(readRememberedLens(storage)).toBeNull();
        rememberLens(dev("id-0", "camera2 0, facing back"), storage);
        expect(Object.keys(storage.data)).toEqual(["nemo:barcode-lens"]);
        expect(readRememberedLens(storage)).toEqual(dev("id-0", "camera2 0, facing back"));
        forgetLens(storage);
        expect(readRememberedLens(storage)).toBeNull();
    });

    it("망가졌거나 모양이 다른 값은 없는 것으로 본다(던지지 않는다)", () => {
        for (const raw of [
            "",
            "not json",
            "null",
            "[]",
            "12",
            '{"deviceId":"","label":"x"}',
            '{"deviceId":1,"label":"x"}',
            '{"deviceId":"a"}',
        ]) {
            expect(readRememberedLens(memoryStorage({ "nemo:barcode-lens": raw }))).toBeNull();
        }
    });

    it("저장소를 못 쓰는 환경(없거나 던지는 저장소)에서도 던지지 않는다", () => {
        const broken: StorageLike = {
            getItem: () => {
                throw new Error("denied");
            },
            setItem: () => {
                throw new Error("denied");
            },
            removeItem: () => {
                throw new Error("denied");
            },
        };
        expect(() => rememberLens(dev("a", "b"), broken)).not.toThrow();
        expect(readRememberedLens(broken)).toBeNull();
        expect(() => forgetLens(broken)).not.toThrow();
        expect(() => rememberLens(dev("a", "b"), null)).not.toThrow();
        expect(readRememberedLens(null)).toBeNull();
        expect(() => forgetLens(null)).not.toThrow();
    });
});
