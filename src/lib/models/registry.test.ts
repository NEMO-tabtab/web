import { statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { FIRST_DOWNLOAD_BYTES, MODEL_URL, ORT_BASE } from "@/lib/cutout/engine";
import { SAM_DOWNLOAD_BYTES, SAM_FILES } from "@/lib/cutout/mobileSam";

import { DELIVERIES, MODEL_ASSETS, assetBytes, findAsset } from "./registry";

const root = process.cwd();

/** 목록의 주소를 이 저장소 안의 실제 파일로 옮긴다. 실행 파일은 빌드 전에 public/vendor 로 복사되므로 원본 폴더에서 본다 */
function sourceOf(url: string): string {
    const vendor = /^\/vendor\/onnxruntime-web\/[^/]+\/(.+)$/.exec(url);
    if (vendor) return path.join(root, "node_modules", "onnxruntime-web", "dist", vendor[1]);
    return path.join(root, "public", url);
}

describe("모델 목록(#340)", () => {
    it("모델 id 가 겹치지 않고 받는 방식이 알려진 것이다", () => {
        const ids = MODEL_ASSETS.map((asset) => asset.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const asset of MODEL_ASSETS) {
            expect(DELIVERIES, asset.id).toContain(asset.delivery);
            expect(asset.files.length, asset.id).toBeGreaterThan(0);
            expect(asset.label, asset.id).not.toBe("");
        }
    });

    it("적어 둔 파일 크기가 실제 파일 크기와 같다", () => {
        // 다른 사이트의 파일(fetcher)은 저장소에 없다 — 아래에서 받는 코드의 값과 맞춰 본다
        for (const asset of MODEL_ASSETS.filter((each) => !each.fetcher)) {
            for (const file of asset.files) {
                expect(file.bytes, file.url).toBe(statSync(sourceOf(file.url)).size);
            }
        }
    });

    it("주소는 앱 주소 기준 경로이고(다른 곳에서 받는 것은 https) 서로 겹치지 않는다", () => {
        const urls = MODEL_ASSETS.flatMap((asset) => asset.files.map((file) => file.url));
        for (const asset of MODEL_ASSETS) {
            for (const file of asset.files) {
                expect(file.url.startsWith(asset.fetcher ? "https://" : "/"), file.url).toBe(true);
            }
        }
        expect(new Set(urls).size).toBe(urls.length);
    });

    it("꾹 눌러 오리기의 목록이 그 코드가 받는 주소·크기와 같다", () => {
        const hold = findAsset("hold-cutout");
        expect(hold.fetcher).toBe("sam");
        expect(hold.delivery).toBe("background");
        expect(hold.files).toEqual(
            [SAM_FILES.encoder, SAM_FILES.decoder].map(({ url, bytes }) => ({ url, bytes })),
        );
        expect(assetBytes(hold)).toBe(SAM_DOWNLOAD_BYTES);
    });

    it("오리기 모델의 목록이 오리기 코드가 쓰는 주소와 같다", () => {
        const cutout = findAsset("cutout");
        expect(cutout.files.map((file) => file.url)).toEqual([
            MODEL_URL,
            `${ORT_BASE}ort.wasm.min.mjs`,
            `${ORT_BASE}ort-wasm-simd-threaded.mjs`,
            `${ORT_BASE}ort-wasm-simd-threaded.wasm`,
        ]);
        expect(assetBytes(cutout)).toBe(FIRST_DOWNLOAD_BYTES);
    });

    it("없는 모델을 찾으면 오류", () => {
        expect(() => findAsset("nope")).toThrow();
    });
});
