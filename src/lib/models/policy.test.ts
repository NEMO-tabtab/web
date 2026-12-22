import { describe, expect, it } from "vitest";

import { RETRY_AFTER_MS, decidePrefetch, shouldRetry, type PrefetchEnv } from "./policy";

const NEED = 19 * 1024 * 1024;
const good: PrefetchEnv = {
    online: true,
    hasWorker: true,
    saveData: false,
    connectionType: "wifi",
    storage: { quota: 5_000_000_000, usage: 100_000_000 },
};

describe("미리 받기 정책(#340)", () => {
    it("Wi-Fi 이고 모든 조건이 맞으면 받는다", () => {
        expect(decidePrefetch(good, NEED)).toEqual({ run: true, reason: "ok" });
    });

    it("유선도 무료 연결로 본다", () => {
        expect(decidePrefetch({ ...good, connectionType: "ethernet" }, NEED).run).toBe(true);
    });

    it("모바일 데이터이거나 알 수 없는 연결이면 받지 않는다", () => {
        expect(decidePrefetch({ ...good, connectionType: "cellular" }, NEED)).toEqual({
            run: false,
            reason: "metered",
        });
        expect(decidePrefetch({ ...good, connectionType: "bluetooth" }, NEED).reason).toBe("metered");
        expect(decidePrefetch({ ...good, connectionType: undefined }, NEED)).toEqual({
            run: false,
            reason: "unknown-network",
        });
    });

    it("연결 종류를 몰라도 사용자가 받아 두기를 허락했으면 받는다(#559)", () => {
        const unknown = { ...good, connectionType: undefined };
        expect(decidePrefetch({ ...unknown, unknownNetworkOk: true }, NEED)).toEqual({ run: true, reason: "ok" });
        expect(decidePrefetch({ ...unknown, unknownNetworkOk: false }, NEED).reason).toBe("unknown-network");
        // 허락은 '모르는 연결'에만 쓴다 — 모바일 데이터라고 알려 주면 그대로 받지 않는다
        expect(decidePrefetch({ ...good, connectionType: "cellular", unknownNetworkOk: true }, NEED).reason).toBe(
            "metered",
        );
        // 허락했어도 오프라인·데이터 절약·저장 공간 부족은 그대로 막는다
        expect(decidePrefetch({ ...unknown, unknownNetworkOk: true, online: false }, NEED).reason).toBe("offline");
        expect(decidePrefetch({ ...unknown, unknownNetworkOk: true, saveData: true }, NEED).reason).toBe("save-data");
        const tight = { quota: 600_000_000, usage: 500_000_000 };
        expect(decidePrefetch({ ...unknown, unknownNetworkOk: true, storage: tight }, NEED).reason).toBe("low-storage");
    });

    it("오프라인, 서비스 워커 없음, 데이터 절약 모드면 받지 않는다", () => {
        expect(decidePrefetch({ ...good, online: false }, NEED).reason).toBe("offline");
        expect(decidePrefetch({ ...good, hasWorker: false }, NEED).reason).toBe("no-worker");
        expect(decidePrefetch({ ...good, saveData: true }, NEED).reason).toBe("save-data");
    });

    it("남은 저장 공간이 받을 크기의 몇 배에 못 미치면 받지 않는다", () => {
        // 남은 100MB — 최소 150MB 에 못 미친다
        const tight = { quota: 600_000_000, usage: 500_000_000 };
        expect(decidePrefetch({ ...good, storage: tight }, NEED)).toEqual({ run: false, reason: "low-storage" });
        // 받을 크기가 크면(100MB) 그 네 배가 필요하다
        const medium = { quota: 1_000_000_000, usage: 700_000_000 };
        expect(decidePrefetch({ ...good, storage: medium }, 100 * 1024 * 1024).reason).toBe("low-storage");
        expect(decidePrefetch({ ...good, storage: medium }, NEED).run).toBe(true);
    });

    it("저장 공간을 모르면 막지 않는다", () => {
        expect(decidePrefetch({ ...good, storage: undefined }, NEED).run).toBe(true);
        expect(decidePrefetch({ ...good, storage: { quota: undefined, usage: 1 } }, NEED).run).toBe(true);
    });

    it("우선순위: 오프라인이 다른 이유보다 먼저 말해진다", () => {
        expect(
            decidePrefetch({ ...good, online: false, saveData: true, connectionType: "cellular" }, NEED).reason,
        ).toBe("offline");
    });

    it("실패한 뒤에는 6시간이 지나야 다시 시도한다", () => {
        expect(shouldRetry(null, 1000)).toBe(true);
        expect(shouldRetry(1000, 1000 + RETRY_AFTER_MS - 1)).toBe(false);
        expect(shouldRetry(1000, 1000 + RETRY_AFTER_MS)).toBe(true);
    });
});
