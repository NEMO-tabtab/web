import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { EXPERIMENTS, FLOW, STATUSES, STATUS_ORDER, labPath } from "./experiments";

/*
 * 실험 목록과 시험 화면이 docs/experiments.md 의 규칙을 지키는지 본다(#320).
 * E2(목록에 올리기), E3(여는 조건), E4(사용자 기록 저장소를 건드리지 않기), E5(붙인 뒤 지우기)를 도구가 지키게 한다.
 */

const LAB_DIR = join(process.cwd(), "src/app/dev/lab");
const pageFile = (issue: number) => join(LAB_DIR, String(issue), "page.tsx");

/** 시험 화면 폴더 안의 소스 파일을 모두 읽는다 */
function sourcesOf(issue: number): string[] {
    const found: string[] = [];
    const walk = (dir: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith("._")) continue;
            const path = join(dir, entry.name);
            if (entry.isDirectory()) walk(path);
            else if (/\.(ts|tsx)$/.test(entry.name)) found.push(readFileSync(path, "utf8"));
        }
    };
    walk(join(LAB_DIR, String(issue)));
    return found;
}

describe("실험 목록", () => {
    it("모든 상태에 제목과 설명이 있고, 보여 주는 순서에 빠짐이 없다", () => {
        expect([...STATUS_ORDER].sort()).toEqual(Object.keys(STATUSES).sort());
        for (const status of Object.values(STATUSES)) {
            expect(status.title).not.toBe("");
            expect(status.description).not.toBe("");
        }
    });

    it("진행 순서가 비어 있지 않다", () => {
        expect(FLOW.length).toBeGreaterThan(0);
    });

    it("이슈 번호가 겹치지 않는다", () => {
        const issues = EXPERIMENTS.map((experiment) => experiment.issue);
        expect(new Set(issues).size).toBe(issues.length);
    });

    it("목록에 없는 시험 화면 폴더가 없다(E2)", () => {
        const folders = readdirSync(LAB_DIR, { withFileTypes: true })
            .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
            .map((entry) => Number(entry.name));
        const listed = EXPERIMENTS.filter((experiment) => experiment.hasPage).map((experiment) => experiment.issue);
        expect(folders.sort()).toEqual(listed.sort());
    });

    it("시험 중·확인됨은 확인할 것을 적고, 앱에 붙임은 PR 번호를 적는다", () => {
        for (const experiment of EXPERIMENTS) {
            if (experiment.status === "testing" || experiment.status === "verified") {
                expect(experiment.checks.length, `#${experiment.issue} 확인할 것`).toBeGreaterThan(0);
            }
            if (experiment.status === "applied") {
                expect(experiment.pr, `#${experiment.issue} 앱에 붙인 PR`).toBeDefined();
            }
        }
    });

    it("앱에 붙이거나 접은 실험은 시험 화면을 남기지 않는다(E5)", () => {
        for (const experiment of EXPERIMENTS) {
            if (experiment.keepPage) continue;
            if (experiment.status === "applied" || experiment.status === "dropped") {
                expect(experiment.hasPage, `#${experiment.issue}`).toBe(false);
                expect(labPath(experiment)).toBeNull();
            }
        }
    });

    it("남겨 두기로 한 시험 화면은 앱에 붙인 실험이고 실제로 있다(E5의 예외)", () => {
        for (const experiment of EXPERIMENTS.filter((each) => each.keepPage)) {
            expect(experiment.status, `#${experiment.issue}`).toBe("applied");
            expect(experiment.hasPage, `#${experiment.issue}`).toBe(true);
        }
    });
});

/*
 * 실험이 아직 없을 수 있다 — 항목마다 테스트를 만들면 빈 묶음이 오류가 된다.
 * 규칙마다 테스트 하나가 목록을 돌며 확인하고, 실패 메시지에 이슈 번호를 담는다.
 */
describe("시험 화면", () => {
    const withPage = EXPERIMENTS.filter((experiment) => experiment.hasPage);

    it("화면 파일이 있다", () => {
        for (const experiment of withPage) {
            expect(existsSync(pageFile(experiment.issue)), `#${experiment.issue} 화면 파일`).toBe(true);
        }
    });

    it("여는 조건을 걸었다(E3)", () => {
        for (const experiment of withPage) {
            const page = readFileSync(pageFile(experiment.issue), "utf8");
            if (experiment.writes) {
                // 데이터를 바꾸거나 밖으로 보내는 화면은 숨은 입구(DevGate)로 열면 안 된다 — 환경변수로만
                expect(page, `#${experiment.issue} 환경변수로 막기`).toContain("DEV_TOOLS_ALWAYS_ON");
                expect(page, `#${experiment.issue} DevGate 쓰지 않기`).not.toContain("DevGate");
            } else {
                expect(page, `#${experiment.issue} 여는 조건`).toMatch(/DevGate|DEV_TOOLS_ALWAYS_ON/);
            }
        }
    });

    it("사용자의 기록 저장소를 건드리지 않는다(E4)", () => {
        for (const experiment of withPage) {
            for (const source of sourcesOf(experiment.issue)) {
                expect(source, `#${experiment.issue} 기록 저장소`).not.toMatch(/from\s+["']@\/lib\/db(\/|["'])/);
            }
        }
    });
});
