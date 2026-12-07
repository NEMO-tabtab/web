import { describe, expect, it } from "vitest";

import {
    CONSENT_KEY,
    INSTALL_ID_KEY,
    QUEUE_KEY,
    parseConsent,
    randomInstallId,
    readConsent,
    readInstallId,
    writeConsent,
    type KeyValueStore,
} from "./consent";

function memoryStore(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial));
    const store: KeyValueStore = {
        getItem: (key) => data.get(key) ?? null,
        setItem: (key, value) => void data.set(key, value),
        removeItem: (key) => void data.delete(key),
    };
    return { store, data };
}

const ID = "3f2b6c1e-8a64-4d0e-9b7a-2c5d1e0f4a11";

describe("동의 읽기", () => {
    it("적은 적이 없거나 이상한 값이면 '정하지 않음'이다", () => {
        expect(readConsent(memoryStore().store)).toBe("unset");
        for (const bad of [null, undefined, "", "yes", "GRANTED", 1, {}, "toString"])
            expect(parseConsent(bad)).toBe("unset");
        expect(parseConsent("granted")).toBe("granted");
        expect(parseConsent("denied")).toBe("denied");
    });

    it("저장소를 쓸 수 없으면(null) 동의한 것이 아니다", () => {
        expect(readConsent(null)).toBe("unset");
        expect(writeConsent("granted", null)).toBe(false);
    });

    it("저장소가 던져도 '정하지 않음'이다", () => {
        const broken: KeyValueStore = {
            getItem: () => {
                throw new Error("막힘");
            },
            setItem: () => undefined,
            removeItem: () => undefined,
        };
        expect(readConsent(broken)).toBe("unset");
        expect(readInstallId(broken)).toBeNull();
    });
});

describe("동의하기·끄기", () => {
    it("동의하면 설치 번호를 만들고, 다시 동의해도 번호는 그대로다", () => {
        const { store } = memoryStore();
        expect(writeConsent("granted", store, () => ID)).toBe(true);
        expect(readConsent(store)).toBe("granted");
        expect(readInstallId(store)).toBe(ID);

        writeConsent("granted", store, () => "11111111-1111-4111-8111-111111111111");
        expect(readInstallId(store)).toBe(ID);
    });

    it("거절하면 설치 번호와 쌓아 둔 항목을 지운다", () => {
        const { store, data } = memoryStore();
        writeConsent("granted", store, () => ID);
        data.set(QUEUE_KEY, "[]");

        writeConsent("denied", store);
        expect(readConsent(store)).toBe("denied");
        expect(data.has(INSTALL_ID_KEY)).toBe(false);
        expect(data.has(QUEUE_KEY)).toBe(false);
    });

    it("끈 뒤에 다시 동의하면 새 번호가 된다", () => {
        const { store } = memoryStore();
        writeConsent("granted", store, () => ID);
        writeConsent("denied", store);
        writeConsent("granted", store, () => "22222222-2222-4222-8222-222222222222");
        expect(readInstallId(store)).toBe("22222222-2222-4222-8222-222222222222");
    });

    it("'정하지 않음'으로 되돌리면 동의 표시도 지운다", () => {
        const { store, data } = memoryStore();
        writeConsent("granted", store, () => ID);
        writeConsent("unset", store);
        expect(data.has(CONSENT_KEY)).toBe(false);
        expect(data.has(INSTALL_ID_KEY)).toBe(false);
    });

    it("설치 번호 모양이 이상하면 없는 것으로 본다", () => {
        expect(readInstallId(memoryStore({ [INSTALL_ID_KEY]: "내-계정-아이디" }).store)).toBeNull();
        expect(readInstallId(memoryStore({ [INSTALL_ID_KEY]: ID }).store)).toBe(ID);
    });

    it("무작위 번호는 UUID 모양이고 매번 다르다", () => {
        const a = randomInstallId();
        const b = randomInstallId();
        expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        expect(a).not.toBe(b);
    });
});
