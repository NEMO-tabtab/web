import { describe, expect, it } from "vitest";

import type { StatsEvent } from "./events";
import { BATCH_MAX, MAX_AGE_MS, QUEUE_MAX, enqueue, parseQueue, takeBatch } from "./queue";

const event = (at: number, name: StatsEvent["name"] = "listing_cleared"): StatsEvent => ({ name, at, props: {} });

describe("쌓기", () => {
    it("순서대로 뒤에 붙는다", () => {
        const queue = enqueue(enqueue([], event(1), 1), event(2), 2);
        expect(queue.map((each) => each.at)).toEqual([1, 2]);
    });

    it("200개를 넘으면 오래된 것부터 버린다", () => {
        let queue: StatsEvent[] = [];
        for (let at = 1; at <= QUEUE_MAX + 5; at++) queue = enqueue(queue, event(at), at);
        expect(queue).toHaveLength(QUEUE_MAX);
        expect(queue[0].at).toBe(6);
        expect(queue.at(-1)!.at).toBe(QUEUE_MAX + 5);
    });

    it("일주일이 지난 것은 버린다", () => {
        const queue = enqueue([event(0)], event(MAX_AGE_MS + 1), MAX_AGE_MS + 1);
        expect(queue.map((each) => each.at)).toEqual([MAX_AGE_MS + 1]);
    });
});

describe("묶기", () => {
    it("앞에서부터 50개를 떼고 나머지를 남긴다", () => {
        const queue = Array.from({ length: 120 }, (_, i) => event(i));
        const { batch, rest } = takeBatch(queue);
        expect(batch).toHaveLength(BATCH_MAX);
        expect(batch[0].at).toBe(0);
        expect(rest).toHaveLength(70);
        expect(rest[0].at).toBe(BATCH_MAX);
    });

    it("적으면 전부 떼고 남는 것이 없다", () => {
        expect(takeBatch([event(1)])).toEqual({ batch: [event(1)], rest: [] });
        expect(takeBatch([])).toEqual({ batch: [], rest: [] });
    });
});

describe("기기에 적어 둔 글 읽기", () => {
    it("깨졌거나 배열이 아니면 빈 목록이다", () => {
        expect(parseQueue(null)).toEqual([]);
        expect(parseQueue("{깨진")).toEqual([]);
        expect(parseQueue('{"a":1}')).toEqual([]);
    });

    it("올바른 항목은 읽고, 목록에 맞지 않는 항목과 시각이 이상한 항목은 버린다", () => {
        const raw = JSON.stringify([
            { name: "listing_set", at: 5, props: { kind: "sell", priced: true } },
            { name: "product_name_typed", at: 6, props: { name: "맥북" } },
            { name: "listing_set", at: "어제", props: { kind: "sell", priced: true } },
            { name: "listing_set", at: 7, props: { kind: "경매", priced: true } },
            "문자열",
            null,
        ]);
        expect(parseQueue(raw)).toEqual([{ name: "listing_set", at: 5, props: { kind: "sell", priced: true } }]);
    });

    it("누가 기기의 글에 기록의 내용을 끼워 넣어도 읽을 때 걸러진다", () => {
        const raw = JSON.stringify([
            { name: "product_saved", at: 1, props: { source: "add", photo: true, series: true, name: "비밀 물건" } },
        ]);
        expect(JSON.stringify(parseQueue(raw))).not.toContain("비밀 물건");
    });
});
