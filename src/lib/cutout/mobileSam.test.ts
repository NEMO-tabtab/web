import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import {
    SAM_DOWNLOAD_BYTES,
    SAM_DOWNLOAD_MB,
    SAM_EDGE,
    SAM_FILES,
    SamError,
    downloadFile,
    downloadSamFiles,
    pickWholeCandidate,
    samCutoutMask,
    samErrorKind,
    samFailureText,
    samLayout,
    samMaskFromLogits,
    samStatus,
    toSamInput,
    toSamPrompt,
    type DownloadDeps,
} from "./mobileSam";

describe("samLayout", () => {
    it("긴 변을 1024 로 맞추고 비율을 지킨다", () => {
        expect(samLayout(640, 640)).toMatchObject({ scale: 1.6, width: 1024, height: 1024 });
        expect(samLayout(2048, 1024)).toMatchObject({ scale: 0.5, width: 1024, height: 512 });
        expect(samLayout(720, 1280)).toMatchObject({ scale: 0.8, width: 576, height: 1024 });
    });

    it("1024 틀을 넘지 않는다", () => {
        const layout = samLayout(1001, 333);
        expect(layout.width).toBeLessThanOrEqual(SAM_EDGE);
        expect(layout.height).toBeLessThanOrEqual(SAM_EDGE);
    });
});

describe("toSamInput", () => {
    it("높이×너비×3 순서로 0~255 그대로 담고, 남는 곳은 0 으로 채운다", () => {
        const layout = { scale: 1, width: 2, height: 1 };
        // 두 화소: (10,20,30), (40,50,60). 알파는 무시한다
        const rgba = Uint8ClampedArray.from([10, 20, 30, 255, 40, 50, 60, 255]);
        const input = toSamInput(rgba, layout);

        expect(input).toHaveLength(SAM_EDGE * SAM_EDGE * 3);
        expect(Array.from(input.slice(0, 6))).toEqual([10, 20, 30, 40, 50, 60]);
        expect(input[6]).toBe(0); // 오른쪽 남는 곳
        expect(input[SAM_EDGE * 3]).toBe(0); // 아래 줄
    });

    it("둘째 줄은 틀의 너비(1024) 간격으로 놓는다", () => {
        const layout = { scale: 1, width: 1, height: 2 };
        const rgba = Uint8ClampedArray.from([1, 2, 3, 255, 4, 5, 6, 255]);
        const input = toSamInput(rgba, layout);

        expect(Array.from(input.slice(SAM_EDGE * 3, SAM_EDGE * 3 + 3))).toEqual([4, 5, 6]);
    });
});

describe("toSamPrompt", () => {
    it("원래 사진 기준 0~1 점을 1024 틀의 좌표로 바꾸고, 마지막에 '점 아님'을 붙인다", () => {
        const layout = samLayout(640, 320); // 배율 1.6
        const prompt = toSamPrompt([{ x: 0.5, y: 0.5, label: 1 }], layout, 640, 320);

        expect(prompt.count).toBe(2);
        expect(Array.from(prompt.coords)).toEqual([512, 256, 0, 0]);
        expect(Array.from(prompt.labels)).toEqual([1, -1]);
    });

    it("여러 점은 순서대로, 물건 아님(0)도 담는다", () => {
        const prompt = toSamPrompt(
            [
                { x: 0.25, y: 0.25, label: 1 },
                { x: 0.75, y: 0.75, label: 0 },
            ],
            samLayout(1024, 1024),
            1024,
            1024,
        );

        expect(prompt.count).toBe(3);
        expect(Array.from(prompt.coords)).toEqual([256, 256, 768, 768, 0, 0]);
        expect(Array.from(prompt.labels)).toEqual([1, 0, -1]);
    });
});

describe("pickWholeCandidate", () => {
    // 실제로 본 값(#380): 입을 눌렀을 때 [한 개짜리 2.2%, 부분 0.8%, 부분 2.2%, 전체 16.5%], 맞다고 본 정도 [0.889, 0.98, 0.986, 0.912]
    it("첫째를 빼고 맞다고 본 정도가 충분한 것 중 가장 큰 것을 고른다", () => {
        expect(pickWholeCandidate([0.022, 0.008, 0.022, 0.165], [0.889, 0.98, 0.986, 0.912])).toBe(3);
    });

    it("가장 큰 것을 모델이 못 믿으면 그다음으로 큰 것을 고른다", () => {
        expect(pickWholeCandidate([0.1, 0.02, 0.05, 0.3], [0.9, 0.9, 0.95, 0.5])).toBe(2);
    });

    it("믿을 만한 후보가 없으면 맞다고 본 정도가 가장 높은 것", () => {
        expect(pickWholeCandidate([0.1, 0.02, 0.05, 0.3], [0.9, 0.5, 0.7, 0.6])).toBe(2);
    });

    it("후보가 하나뿐이면 그것", () => {
        expect(pickWholeCandidate([0.2], [0.99])).toBe(0);
        expect(pickWholeCandidate([], [])).toBe(0);
    });
});

describe("samMaskFromLogits", () => {
    it("0 이 경계이고, 클수록 물건 쪽 값에 가깝다", () => {
        const mask = samMaskFromLogits(Float32Array.from([-10, 0, 10]), 0, 3, 1);

        expect(mask.data[0]).toBeLessThan(0.001);
        expect(mask.data[1]).toBeCloseTo(0.5);
        expect(mask.data[2]).toBeGreaterThan(0.999);
    });

    it("여러 후보가 이어 붙은 값에서 offset 부터 읽는다", () => {
        const logits = Float32Array.from([-10, -10, 10, 10]); // 후보 둘, 각 두 화소
        const second = samMaskFromLogits(logits, 2, 2, 1);

        expect(second.data[0]).toBeGreaterThan(0.999);
    });
});

describe("받는 파일", () => {
    it("커밋을 고정한 주소와 크기·해시가 있다", () => {
        for (const file of Object.values(SAM_FILES)) {
            expect(file.url).toMatch(/\/resolve\/[0-9a-f]{40}\//);
            expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
            expect(file.bytes).toBeGreaterThan(10_000_000);
        }
        expect(SAM_DOWNLOAD_BYTES).toBe(SAM_FILES.encoder.bytes + SAM_FILES.decoder.bytes);
    });
});

describe("samCutoutMask", () => {
    it("0.5 에서 반으로 자른 뒤 가장자리를 흐린다 — 손으로 그린 둘레와 같은 처리", () => {
        // 한 줄 5화소: 물건(1) 둘, 배경 셋. 반으로 자른 값은 [0,0,1,1,0] 이고 흐리면 경계가 부드러워진다
        const soft = { width: 5, height: 1, data: Float32Array.from([0.1, 0.4, 0.6, 0.9, 0.3]) };
        const shape = samCutoutMask(soft);

        // 물건 한가운데는 그대로 켜져 있고, 먼 배경은 꺼져 있다
        expect(shape.data[2]).toBeGreaterThan(0.5);
        expect(shape.data[3]).toBeGreaterThan(0.5);
        expect(shape.data[0]).toBeLessThan(0.5);
        // 경계는 0 과 1 사이다(계단이 아니다)
        expect(shape.data[1]).toBeGreaterThan(0);
        expect(shape.data[1]).toBeLessThan(1);
    });

    it("원래 마스크를 바꾸지 않는다", () => {
        const soft = { width: 2, height: 1, data: Float32Array.from([0.2, 0.8]) };
        samCutoutMask(soft);

        expect(Array.from(soft.data)).toEqual([expect.closeTo(0.2), expect.closeTo(0.8)]);
    });
});

describe("안내 문구의 크기", () => {
    it("화면에 적는 크기는 받는 파일의 합을 MiB 로 센 값이다", () => {
        expect(SAM_DOWNLOAD_MB).toBe(Math.round(SAM_DOWNLOAD_BYTES / 1024 / 1024));
        // 결정 기록 0010·docs/features/cutout.md 의 "약 43MB"(휴대폰 저장 공간 표시 기준)와 같다. 파일을 바꾸면 문서도 고친다
        expect(SAM_DOWNLOAD_MB).toBe(43);
    });
});

describe("samFailureText", () => {
    it("까닭마다 알아볼 말을 준다", () => {
        expect(samErrorKind(new SamError("network", "x"))).toBe("network");
        expect(samFailureText(new SamError("network", "x"))).toContain("연결");
        expect(samFailureText(new SamError("checksum", "x"))).toContain("올바르지");
        expect(samFailureText(new RangeError("Array buffer allocation failed"))).toContain("메모리");
        expect(samFailureText(new Error("out of memory"))).toContain("메모리");
    });

    it("모르는 까닭이어도 다른 방법이 있다는 길을 알린다", () => {
        for (const error of [new Error("???"), "문자열", undefined, 42]) {
            expect(samErrorKind(error)).toBe("unknown");
            expect(samFailureText(error)).toContain("다른 방법");
        }
    });
});

describe("downloadFile", () => {
    const payload = Uint8Array.from({ length: 5000 }, (_, i) => i % 251);
    const sha256 = async (bytes: Uint8Array) =>
        Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) =>
            b.toString(16).padStart(2, "0"),
        ).join("");

    const fileOf = async (bytes = payload) => ({
        url: "https://example.test/model.onnx",
        bytes: bytes.length,
        sha256: await sha256(bytes),
    });

    /** 브라우저의 캐시 저장소 대신 쓰는 메모리 구현 */
    function fakeCache(initial: Record<string, Uint8Array> = {}) {
        const store = new Map(Object.entries(initial));
        return {
            store,
            async match(url: string) {
                const bytes = store.get(url);
                return bytes ? new Response(bytes) : undefined;
            },
            async put(url: string, response: Response) {
                store.set(url, new Uint8Array(await response.arrayBuffer()));
            },
            async delete(url: string) {
                return store.delete(url);
            },
        };
    }

    const depsOf = (cache: ReturnType<typeof fakeCache> | null, fetchImpl: DownloadDeps["fetch"]): DownloadDeps => ({
        openCache: async () => cache as unknown as Awaited<ReturnType<DownloadDeps["openCache"]>>,
        fetch: fetchImpl,
    });

    it("받으면서 진행을 알리고, 해시를 확인한 뒤 캐시에 담는다", async () => {
        const file = await fileOf();
        const cache = fakeCache();
        const fetchMock = vi.fn(async () => new Response(payload));
        const seen: number[] = [];

        const bytes = await downloadFile(file, (loaded) => seen.push(loaded), depsOf(cache, fetchMock));

        expect(Array.from(bytes)).toEqual(Array.from(payload));
        expect(seen.length).toBeGreaterThan(0);
        expect(seen[seen.length - 1]).toBe(payload.length);
        expect(cache.store.has(file.url)).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("받아 둔 것이 있으면 다시 받지 않는다", async () => {
        const file = await fileOf();
        const fetchMock = vi.fn(async () => new Response(payload));

        const bytes = await downloadFile(file, () => undefined, depsOf(fakeCache({ [file.url]: payload }), fetchMock));

        expect(bytes.length).toBe(payload.length);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("받아 둔 것이 깨져 있으면 지우고 한 번 다시 받는다", async () => {
        const file = await fileOf();
        const broken = payload.slice(0, 100);
        const cache = fakeCache({ [file.url]: broken });
        const fetchMock = vi.fn(async () => new Response(payload));

        const bytes = await downloadFile(file, () => undefined, depsOf(cache, fetchMock));

        expect(bytes.length).toBe(payload.length);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(cache.store.get(file.url)?.length).toBe(payload.length);
    });

    it("받은 파일이 해시와 다르면 쓰지 않고 캐시에도 담지 않는다", async () => {
        const file = await fileOf();
        const cache = fakeCache();
        const tampered = payload.slice().reverse();

        await expect(
            downloadFile(
                file,
                () => undefined,
                depsOf(cache, async () => new Response(tampered)),
            ),
        ).rejects.toMatchObject({
            kind: "checksum",
        });
        expect(cache.store.size).toBe(0);
    });

    it("알려진 크기보다 크거나 작은 파일은 바뀐 파일이라 쓰지 않는다", async () => {
        const file = await fileOf();
        const cache = fakeCache();
        const bigger = new Uint8Array(payload.length + 10);
        bigger.set(payload);

        await expect(
            downloadFile(
                file,
                () => undefined,
                depsOf(cache, async () => new Response(bigger)),
            ),
        ).rejects.toMatchObject({ kind: "checksum" });
        await expect(
            downloadFile(
                file,
                () => undefined,
                depsOf(cache, async () => new Response(payload.slice(0, 100))),
            ),
        ).rejects.toMatchObject({ kind: "checksum" });
        expect(cache.store.size).toBe(0);
    });

    it("연결이 안 되거나 서버가 거절하면 network 오류다", async () => {
        const file = await fileOf();

        await expect(
            downloadFile(
                file,
                () => undefined,
                depsOf(fakeCache(), async () => {
                    throw new TypeError("Failed to fetch");
                }),
            ),
        ).rejects.toMatchObject({ kind: "network" });
        await expect(
            downloadFile(
                file,
                () => undefined,
                depsOf(fakeCache(), async () => new Response("nope", { status: 404 })),
            ),
        ).rejects.toMatchObject({ kind: "network" });
    });

    it("받는 도중에 끊기면 network 오류다", async () => {
        const file = await fileOf();
        const broken = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(payload.slice(0, 100));
            },
            pull() {
                throw new TypeError("network error");
            },
        });

        await expect(
            downloadFile(
                file,
                () => undefined,
                depsOf(fakeCache(), async () => new Response(broken)),
            ),
        ).rejects.toMatchObject({ kind: "network" });
    });

    it("저장 공간이 모자라 캐시에 못 담아도 이번에는 쓸 수 있다", async () => {
        const file = await fileOf();
        const cache = fakeCache();
        cache.put = async () => {
            throw new DOMException("quota", "QuotaExceededError");
        };

        const bytes = await downloadFile(
            file,
            () => undefined,
            depsOf(cache, async () => new Response(payload)),
        );

        expect(bytes.length).toBe(payload.length);
    });

    it("캐시 저장소를 쓸 수 없는 환경(null)에서도 받아서 쓴다", async () => {
        const file = await fileOf();

        const bytes = await downloadFile(
            file,
            () => undefined,
            depsOf(null, async () => new Response(payload)),
        );

        expect(bytes.length).toBe(payload.length);
    });
});

describe("서비스 워커", () => {
    it("모델을 받는 주소는 서비스 워커가 따로 담지 않는다(저장 공간이 두 배로 쓰이지 않게)", () => {
        const sw = readFileSync(join(process.cwd(), "src/app/sw.ts"), "utf8");

        for (const file of Object.values(SAM_FILES)) {
            expect(sw).toContain(`"${new URL(file.url).hostname}"`);
        }
        expect(sw).toMatch(/hostname === "huggingface\.co",\s*\n\s*handler: new NetworkOnly\(\)/);
    });
});

describe("뒤에서 받기와 화면에서 받기가 겹칠 때(#465)", () => {
    it("동시에 불러도 한 번만 받고, 실패하면 잊어서 다음에 다시 받는다", async () => {
        let calls = 0;
        let answer: (response: Response) => void = () => {};
        const deps: DownloadDeps = {
            openCache: async () => null,
            fetch: () => {
                calls += 1;
                return new Promise<Response>((resolve) => {
                    answer = resolve;
                });
            },
        };

        const behind = downloadSamFiles(undefined, deps);
        const onScreen = downloadSamFiles(undefined, deps);
        expect(samStatus()).toBe("loading");
        await vi.waitFor(() => expect(calls).toBe(1));
        answer(new Response("no", { status: 500 }));
        await expect(behind).rejects.toThrow();
        await expect(onScreen).rejects.toThrow();
        expect(samStatus()).toBe("idle");

        const again = downloadSamFiles(undefined, deps);
        await vi.waitFor(() => expect(calls).toBe(2));
        answer(new Response("no", { status: 500 }));
        await expect(again).rejects.toThrow();
    });
});
