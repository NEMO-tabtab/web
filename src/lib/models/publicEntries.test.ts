import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { installUrls, publicEntries } from "../../../scripts/public-entries.mjs";

import { MODEL_ASSETS } from "./registry";

/** 임시 public 폴더를 만든다 */
function fakePublic(files: Record<string, string>): string {
    const dir = mkdtempSync(path.join(tmpdir(), "nemo-public-"));
    for (const [name, text] of Object.entries(files)) {
        const full = path.join(dir, name);
        mkdirSync(path.dirname(full), { recursive: true });
        writeFileSync(full, text);
    }
    return dir;
}

const files = {
    "manifest.json": "{}",
    "images/logo.png": "png",
    "models/a.onnx": "model",
    "models/a-LICENSE.txt": "license",
    "vendor/ort/1/b.wasm": "wasm",
    "vendor/ort/1/c.mjs": "js",
    "sw.js": "worker",
    ".well-known/x": "x",
    "._manifest.json": "fork",
};

const urls = (entries: { url: string }[]) => entries.map((entry) => entry.url).sort();

describe("설치 때 미리 받는 파일 목록(#340)", () => {
    it("큰 파일 폴더는 통째로 빼고, 서비스 워커 산출물과 숨은 파일도 뺀다", () => {
        const dir = fakePublic(files);
        const entries = publicEntries({ dir, heavyDirs: new Set(["/models", "/vendor"]) });
        expect(urls(entries)).toEqual(["/images/logo.png", "/manifest.json"]);
    });

    it("설치 때 함께 받기로 정한 파일은 큰 파일 폴더 안에서도 넣는다", () => {
        const dir = fakePublic(files);
        const entries = publicEntries({
            dir,
            heavyDirs: new Set(["/models", "/vendor"]),
            keep: new Set(["/models/a.onnx", "/vendor/ort/1/b.wasm"]),
        });
        expect(urls(entries)).toEqual(["/images/logo.png", "/manifest.json", "/models/a.onnx", "/vendor/ort/1/b.wasm"]);
    });

    it("파일마다 내용에서 나온 개정판 값이 있고, 내용이 바뀌면 값도 바뀐다", () => {
        const first = publicEntries({ dir: fakePublic({ "a.txt": "one" }) });
        const second = publicEntries({ dir: fakePublic({ "a.txt": "two" }) });
        expect(first[0].revision).toMatch(/^[0-9a-f]{32}$/);
        expect(first[0].revision).not.toBe(second[0].revision);
    });

    it("모델 목록에서 설치 때 받기(install)인 파일만 골라낸다", () => {
        const installs = MODEL_ASSETS.filter((asset) => asset.delivery === "install").flatMap((asset) =>
            asset.files.map((file) => file.url),
        );
        expect([...installUrls()].sort()).toEqual(installs.sort());
    });
});
