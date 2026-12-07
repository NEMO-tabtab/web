/*
 * 사용 통계의 허용 목록(#369, 결정 기록 0016).
 *
 * 모을 수 있는 항목과 그 값의 모양을 여기에 모두 적는다. 값은 정해진 선택지, 참·거짓, 짧은 글자(앱 버전)뿐이고,
 * 이름·사진·가격·메모 같은 기록의 내용은 받을 수 없다. 목록에 없는 이름이나 모양이 다른 값은 `sanitizeEvent` 가 버린다.
 * 항목을 늘리거나 값의 모양을 바꿀 때는 결정 기록 0016과 docs/stats-api.md 를 먼저 고친다.
 */

/** 개수를 구간으로만 보낸다 — 정확한 개수는 받지 않는다 */
export const COUNT_BUCKETS = ["0", "1-4", "5-19", "20-99", "100+"] as const;
export type CountBucket = (typeof COUNT_BUCKETS)[number];

export function bucketOf(count: number): CountBucket {
    if (!Number.isFinite(count) || count < 1) return "0";
    if (count < 5) return "1-4";
    if (count < 20) return "5-19";
    if (count < 100) return "20-99";
    return "100+";
}

/** 값 한 칸의 모양. 글자는 앱 버전처럼 짧은 것만 받는다 */
type ValueSpec =
    | { readonly kind: "enum"; readonly values: readonly string[] }
    | { readonly kind: "bool" }
    | { readonly kind: "text"; readonly max: number };

const choice = <const V extends readonly string[]>(values: V) => ({ kind: "enum", values }) as const;
const flag = { kind: "bool" } as const;
const version = { kind: "text", max: 12 } as const;

export const STATS_EVENTS = {
    app_open: { display: choice(["twa", "standalone", "browser"]), version },
    snapshot: { products: choice(COUNT_BUCKETS), listed: choice(COUNT_BUCKETS) },
    product_saved: { source: choice(["add", "quick", "edit"]), photo: flag, series: flag },
    listing_set: { kind: choice(["sell", "swap"]), priced: flag },
    listing_cleared: {},
    card_opened: { kind: choice(["sell", "swap"]) },
    card_shared: { outcome: choice(["shared", "downloaded", "cancelled"]) },
    list_filter: { filter: choice(["listed"]) },
} as const satisfies Record<string, Record<string, ValueSpec>>;

export type StatsEventName = keyof typeof STATS_EVENTS;

type ValueOf<S> = S extends { kind: "enum"; values: readonly (infer V)[] }
    ? V
    : S extends { kind: "bool" }
      ? boolean
      : S extends { kind: "text" }
        ? string
        : never;

/** 항목마다 넘겨야 하는 값. `track("listing_set", { kind: "sell", priced: true })` */
export type StatsProps<N extends StatsEventName> = {
    [K in keyof (typeof STATS_EVENTS)[N]]: ValueOf<(typeof STATS_EVENTS)[N][K]>;
};

export type StatsValue = string | boolean;

/** 쌓아 두고 보내는 항목 한 개 */
export interface StatsEvent {
    name: StatsEventName;
    /** 일어난 때(ms). 기기 시계라 어긋날 수 있다 */
    at: number;
    props: Record<string, StatsValue>;
}

const isEventName = (name: unknown): name is StatsEventName =>
    typeof name === "string" && Object.prototype.hasOwnProperty.call(STATS_EVENTS, name);

function acceptable(spec: ValueSpec, value: unknown): value is StatsValue {
    if (spec.kind === "bool") return typeof value === "boolean";
    if (typeof value !== "string") return false;
    if (spec.kind === "enum") return spec.values.includes(value);
    return value.length >= 1 && value.length <= spec.max;
}

/**
 * 항목을 목록에 맞게 거른다. 모르는 이름이거나 필요한 값이 없거나 모양이 다르면 null(버린다).
 * 목록에 없는 칸은 조용히 뺀다 — 그래서 실수로 기록의 내용이 섞여도 나가지 않는다.
 */
export function sanitizeEvent(
    name: unknown,
    props: unknown,
): { name: StatsEventName; props: Record<string, StatsValue> } | null {
    if (!isEventName(name)) return null;
    const specs: Record<string, ValueSpec> = STATS_EVENTS[name];
    const given = typeof props === "object" && props !== null ? (props as Record<string, unknown>) : {};

    const clean: Record<string, StatsValue> = {};
    for (const [key, spec] of Object.entries(specs)) {
        const value = Object.prototype.hasOwnProperty.call(given, key) ? given[key] : undefined;
        if (!acceptable(spec, value)) return null;
        clean[key] = value;
    }
    return { name, props: clean };
}
