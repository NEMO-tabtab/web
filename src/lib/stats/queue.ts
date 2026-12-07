import { sanitizeEvent, type StatsEvent } from "./events";

/*
 * 보낼 항목을 기기에 쌓아 두는 규칙(#369). 쌓고 자르고 묶는 계산만 하고, 기기에 쓰는 일은 하지 않는다.
 */

/** 기기에 쌓아 둘 수 있는 항목 수. 넘으면 오래된 것부터 버린다 */
export const QUEUE_MAX = 200;
/** 한 번에 보내는 항목 수 */
export const BATCH_MAX = 50;
/** 이보다 오래된 항목은 버린다(일주일) */
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** 항목을 더한다. 일주일이 지난 것을 먼저 버리고, 200개를 넘으면 오래된 것부터 버린다 */
export function enqueue(queue: readonly StatsEvent[], event: StatsEvent, now: number): StatsEvent[] {
    const fresh = queue.filter((each) => now - each.at <= MAX_AGE_MS);
    return [...fresh, event].slice(-QUEUE_MAX);
}

/** 앞에서부터 한 번에 보낼 만큼 떼어 낸다 */
export function takeBatch(queue: readonly StatsEvent[]): { batch: StatsEvent[]; rest: StatsEvent[] } {
    return { batch: queue.slice(0, BATCH_MAX), rest: queue.slice(BATCH_MAX) };
}

/**
 * 기기에 적어 둔 글을 읽는다. 깨졌거나 누가 고쳐 놓았을 수 있으니, 항목마다 허용 목록으로 다시 거르고
 * 모양이 다른 것은 버린다.
 */
export function parseQueue(raw: string | null): StatsEvent[] {
    if (!raw) return [];
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return [];
    }
    if (!Array.isArray(parsed)) return [];

    const events: StatsEvent[] = [];
    for (const item of parsed) {
        if (typeof item !== "object" || item === null) continue;
        const { name, at, props } = item as Record<string, unknown>;
        const clean = sanitizeEvent(name, props);
        if (clean && typeof at === "number" && Number.isFinite(at)) events.push({ ...clean, at });
    }
    return events.slice(-QUEUE_MAX);
}
