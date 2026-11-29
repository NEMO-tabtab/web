// onnxruntime-web 의 실행 파일 세 개를 public/vendor/onnxruntime-web/<버전>/ 으로 복사한다(#261, 결정 기록 0010).
//
// 누끼(자동 오리기)는 이 파일들을 앱 주소에서 그때그때 받는다. 번들러를 거치지 않으므로(webpackIgnore) public 에 놓아 둔다.
// pnpm install 뒤(postinstall)와 빌드 앞(build)에서 돈다 — 배포 환경이 어느 명령으로 빌드하든 파일이 있게.
// 복사본은 git 에 넣지 않는다(.gitignore).
// 서비스 워커가 설치 때 미리 받지 않도록 next.config.mjs 의 publicEntries 가 이 폴더를 뺀다.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// https://github.com/microsoft/onnxruntime/blob/main/LICENSE
const MIT_LICENSE = `MIT License

Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "node_modules", "onnxruntime-web");
const { version } = JSON.parse(readFileSync(path.join(source, "package.json"), "utf8"));

// 단일 스레드 wasm 실행에 필요한 것만. 스레드·WebGPU 판은 쓰지 않는다
const FILES = ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"];

const vendorRoot = path.join(root, "public", "vendor", "onnxruntime-web");
const target = path.join(vendorRoot, version);
// 예전 버전의 복사본이 남아 배포되지 않게 통째로 비우고 다시 놓는다
rmSync(vendorRoot, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const file of FILES) copyFileSync(path.join(source, "dist", file), path.join(target, file));
// npm 패키지에는 LICENSE 파일이 없다(파일 머리의 주석에만 있다). 함께 내보내도록 MIT 전문을 놓는다
writeFileSync(path.join(target, "LICENSE.txt"), MIT_LICENSE);

console.log(`onnxruntime-web ${version} → public/vendor/onnxruntime-web/${version}/`);
