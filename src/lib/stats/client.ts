import type { StatsPayload } from "@/lib/api/stats";

import { QUEUE_KEY, readConsent, readInstallId, type KeyValueStore } from "./consent";
import { sanitizeEvent, type StatsEvent, type StatsEventName, type StatsProps } from "./events";
import { enqueue, parseQueue, takeBatch } from "./queue";

/*
 * 통계를 쌓고 보내는 일(#369, 결정 기록 0016). 기기와 서버에 닿는 것은 모두 밖에서 받아(`StatsDeps`) 이 파일은
 * 브라우저 없이 시험할 수 있다. 실제로 이어 붙이는 곳은 index.ts.
 *
 * 지키는 것:
 * - 설정이 꺼져 있거나 동의하지 않았으면 아무것도 쌓지 않고 보내지 않는다.
 * - 허용 목록에 맞지 않는 항목은 버린다.
 * - 보내지 못하면 기기에 두었다가 다음에 다시 보낸다. 세 번 잇달아 못 보내면 이번에는 그만둔다.
 */

export interface StatsDeps {
    /** 설정이 켜져 있는가(서버 주소가 있고 통계 설정이 켜진 환경) */
    enabled: boolean;
    /** 이 기기의 저장소. 쓸 수 없으면 null */
    store: () => KeyValueStore | null;
    /** 서버로 보낸다. 받지 못하면 던진다 */
    send: (payload: StatsPayload) => Promise<void>;
    now: () => number;
    appVersion: string;
    /** 잠시 뒤에 실행한다 */
    schedule: (run: () => void, ms: number) => void;
}

/** 쌓은 뒤 이만큼 기다렸다가(그동안 쌓인 것과 함께) 보낸다 */
export const FLUSH_DELAY_MS = 5_000;
/** 잇달아 이만큼 못 보내면 이번에는 그만둔다. 앱을 다시 열면 다시 시도한다 */
export const MAX_FAILURES = 3;

export type FlushResult = "sent" | "empty" | "off" | "failed" | "busy";

/** 같은 내용으로 다시 보내도 소용없는 거절(요청 모양이 틀림) — 보낸 묶음을 버린다 */
function isPermanent(error: unknown): boolean {
    const failure = error as { kind?: string; status?: number } | null;
    return failure?.kind === "http" && (failure.status === 400 || failure.status === 413 || failure.status === 422);
}

export function createStats(deps: StatsDeps) {
    let flushing = false;
    let failures = 0;
    let flushPending = false;

    const active = () => deps.enabled && deps.store() !== null && readConsent(deps.store()) === "granted";

    const readQueue = (store: KeyValueStore) => {
        try {
            return parseQueue(store.getItem(QUEUE_KEY));
        } catch {
            return [];
        }
    };

    const writeQueue = (store: KeyValueStore, queue: StatsEvent[]) => {
        try {
            if (queue.length === 0) store.removeItem(QUEUE_KEY);
            else store.setItem(QUEUE_KEY, JSON.stringify(queue));
        } catch {
            // 저장소가 가득 찼거나 막혔다 — 통계는 앱에 꼭 필요한 일이 아니라서 조용히 넘어간다
        }
    };

    function scheduleFlush() {
        if (flushPending) return;
        flushPending = true;
        deps.schedule(() => {
            flushPending = false;
            void flush();
        }, FLUSH_DELAY_MS);
    }

    /** 항목을 쌓는다. 설정이 꺼져 있거나 동의하지 않았으면 아무것도 하지 않는다 */
    function track<N extends StatsEventName>(name: N, props: StatsProps<N>): void {
        if (!active()) return;
        const store = deps.store()!;
        const clean = sanitizeEvent(name, props);
        if (!clean) return;
        const at = deps.now();
        writeQueue(store, enqueue(readQueue(store), { ...clean, at }, at));
        scheduleFlush();
    }

    /** 쌓인 것을 한 묶음(50개까지) 보낸다. 받으면 그만큼 지우고, 못 받으면 둔다 */
    async function flush(): Promise<FlushResult> {
        if (!active()) return "off";
        if (flushing) return "busy";
        if (failures >= MAX_FAILURES) return "failed";
        const store = deps.store()!;
        const installId = readInstallId(store);
        if (!installId) return "off";

        const queue = readQueue(store);
        if (queue.length === 0) return "empty";
        const { batch } = takeBatch(queue);

        flushing = true;
        try {
            await deps.send({ installId, appVersion: deps.appVersion, sentAt: deps.now(), events: batch });
            failures = 0;
        } catch (error) {
            if (!isPermanent(error)) {
                failures += 1;
                return "failed";
            }
            // 같은 내용은 계속 거절당한다 — 이 묶음은 버리고 나머지를 이어서 보낸다
        } finally {
            flushing = false;
        }

        // 보내는 동안 쌓인 것이 있을 수 있어서 다시 읽고, 보낸 만큼만 앞에서 지운다
        const current = readQueue(store);
        writeQueue(store, current.slice(batch.length));
        if (current.length > batch.length) scheduleFlush();
        return "sent";
    }

    return { track, flush };
}
