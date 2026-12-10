import { QUICK_MS, motionInfo } from "./motions";

/*
 * 가챠 뽑기에서 따온 움직임(#387)의 움직임. styles.ts 의 LAB_CSS 와 같은 규칙을 따른다.
 *
 * - transform·opacity 만 움직인다. 모든 시간은 `--lab-slow`(1 또는 4)를 곱한다.
 * - 움직임은 data-reduced="no" 이고 data-run="on" 일 때만 돈다. 움직임 줄이기에서는 저장했어요 표시(.lab387-still)만 보인다.
 * - 각 움직임의 박자(ms)는 아래 표 한 곳에 있고, 키프레임의 퍼센트는 이 표에서 셈한다. 박자를 고칠 때는 표만 고친다.
 *   움직임 전체 길이는 motions.ts 의 durationMs 와 같아야 한다(styles.test.ts 가 확인한다).
 */

const slow = (ms: number) => `calc(${ms}ms * var(--lab-slow))`;
const pct = (ms: number, total: number) => `${Math.round((ms / total) * 1000) / 10}%`;
const on = (id: string) => `[data-reduced="no"][data-run="on"][data-motion="${id}"]`;

/** 기계 장면 — 동전(coin) → 손잡이(turn) → 캡슐(drop). 저장을 누른 뒤의 시각(ms) */
export const MACHINE_BEATS = {
    lever: { turnAt: 70, turnMs: 320, dropAt: 330, dropMs: 390, leadAt: 90, soundAt: 520 },
    coin: { coinAt: 30, coinMs: 190, turnAt: 240, turnMs: 280, dropAt: 470, dropMs: 330, leadAt: 120, soundAt: 650 },
} as const;

/** 캡슐 딸깍 — 동글이 나타나(in) 두 번 들썩이고(wiggle) 열리면(openAt) 카드가 올라온다(card) */
export const OPEN_BEATS = { inMs: 150, wiggleAt: 200, wiggleMs: 220, openAt: 420, cardMs: 300, soundAt: 420 } as const;

/** 데굴 담기 — 동글이 굴러오고(roll) 멈추면(hitAt) 더미가 흔들리고 개수가 바뀐다 */
export const ROLL_BEATS = { rollAt: 40, hitAt: 470, leadAt: 60, soundAt: 470, countAt: 500 } as const;

const LEVER_MS = motionInfo("lever").durationMs;
const COIN_MS = motionInfo("coin").durationMs;
const OPEN_MS = motionInfo("open").durationMs;
const ROLL_MS = motionInfo("roll").durationMs;

const machine = (id: "lever" | "coin") => {
    const t = MACHINE_BEATS[id];
    const coin = id === "coin" ? MACHINE_BEATS.coin : null;
    return `
${on(id)} .lab387-m-handle { animation: lab387-m-turn ${slow(t.turnMs)} cubic-bezier(0.3, 0.7, 0.4, 1) ${slow(t.turnAt)} both; }
${on(id)} .lab387-m-shake { animation: lab387-m-shake ${slow(t.turnMs)} linear ${slow(t.turnAt)} both; }
${on(id)} .lab387-m-capsule { animation: lab387-m-drop ${slow(t.dropMs)} linear ${slow(t.dropAt)} both; }
${coin ? `${on(id)} .lab387-m-coin { animation: lab387-m-coin ${slow(coin.coinMs)} linear ${slow(coin.coinAt)} both; }` : ""}
${on(id)} .lab387-g-lead { animation: lab387-word ${slow(300)} ease-out ${slow(t.leadAt)} both; }
${on(id)} .lab387-g-sound { animation: lab387-word ${slow(300)} ease-out ${slow(t.soundAt)} both; }`;
};

/** 동글의 세 모습(기본·들썩·열림)을 시각에 맞춰 끊어서 바꾼다 — 값은 다음 키프레임에서 한 번에 바뀐다 */
const openFrames = () => {
    const { wiggleAt, wiggleMs, openAt } = OPEN_BEATS;
    const a = wiggleAt; // 첫 들썩 시작
    const b = wiggleAt + wiggleMs * 0.36; // 기본으로 돌아옴
    const c = wiggleAt + wiggleMs * 0.64; // 둘째 들썩 시작
    const p = (ms: number) => pct(ms, OPEN_MS);
    return `
@keyframes lab387-o-f0 { 0% { opacity: 1; } ${p(a)} { opacity: 0; } ${p(b)} { opacity: 1; } ${p(c)} { opacity: 0; } 100% { opacity: 0; } }
@keyframes lab387-o-f1 { 0% { opacity: 0; } ${p(a)} { opacity: 1; } ${p(b)} { opacity: 0; } ${p(c)} { opacity: 1; } ${p(openAt)} { opacity: 0; } 100% { opacity: 0; } }
@keyframes lab387-o-f2 { 0% { opacity: 0; } ${p(openAt)} { opacity: 1; } 100% { opacity: 1; } }
@keyframes lab387-o-wiggle {
    0%, ${p(a)} { transform: rotate(0deg); animation-timing-function: ease-in-out; }
    ${p(a + wiggleMs * 0.18)} { transform: rotate(-7deg); animation-timing-function: ease-in-out; }
    ${p(a + wiggleMs * 0.5)} { transform: rotate(7deg); animation-timing-function: ease-in-out; }
    ${p(a + wiggleMs * 0.82)} { transform: rotate(-5deg); animation-timing-function: ease-in-out; }
    ${p(openAt)}, 100% { transform: rotate(0deg); }
}`;
};

export const GACHA_CSS = `
/* ---- 가챠 장면의 층 — 저장 화면을 덮고 장면이 돈다 ---- */
.lab387-g-layer { opacity: 0; pointer-events: none; }
.lab387-g-lead, .lab387-g-sound { opacity: 0; }
${["lever", "coin", "open", "roll"]
    .map((id) => `${on(id)} .lab387-g-layer`)
    .join(",\n")} { animation: lab387-layer-in ${slow(120)} ease-out both; }
@keyframes lab387-word {
    0% { opacity: 0; transform: translateY(4px) scale(0.8); }
    30% { opacity: 1; transform: translateY(0) scale(1.15); }
    100% { opacity: 1; transform: translateY(-4px) scale(1); }
}

/* ---- 기계: 레버 돌려 툭(${LEVER_MS}ms) · 동전 넣고 돌려 툭(${COIN_MS}ms) ----
   손잡이는 네 번 딸깍 돌고(드르륵), 그때마다 기계가 살짝 기운다. 캡슐은 나오는 곳에서 솟아 바닥에 닿고 한 번 튀어 굴러간다.
   캡슐이 갈 길(--gacha-*)은 부품이 그림에서 재서 준 칸 수를 LabMachine 이 px 로 바꿔 준다. */
.lab387-m-capsule, .lab387-m-coin { opacity: 0; }
@keyframes lab387-m-turn {
    0% { transform: rotate(0deg); }
    17%, 25% { transform: rotate(90deg); }
    42%, 50% { transform: rotate(180deg); }
    67%, 75% { transform: rotate(270deg); }
    92%, 100% { transform: rotate(360deg); }
}
@keyframes lab387-m-shake {
    0%, 9%, 25%, 34%, 50%, 59%, 75%, 84%, 100% { transform: rotate(0deg); }
    17% { transform: rotate(1.8deg); }
    42% { transform: rotate(-1.5deg); }
    67% { transform: rotate(1.5deg); }
    92% { transform: rotate(-1.1deg); }
}
@keyframes lab387-m-drop {
    0% { transform: translate(0, 0) rotate(0deg) scale(0.2); opacity: 0; }
    14% { transform: translate(0, 0) rotate(0deg) scale(1); opacity: 1; animation-timing-function: ease-in; }
    52% { transform: translate(var(--gacha-dx), var(--gacha-dy)) rotate(-60deg) scale(1); opacity: 1; animation-timing-function: ease-out; }
    68% {
        transform: translate(calc(var(--gacha-dx) - var(--gacha-roll) * 0.45), calc(var(--gacha-dy) - var(--gacha-hop))) rotate(-115deg) scale(1);
        opacity: 1;
        animation-timing-function: ease-in;
    }
    84%, 100% { transform: translate(calc(var(--gacha-dx) - var(--gacha-roll)), var(--gacha-dy)) rotate(-170deg) scale(1); opacity: 1; }
}
/* 동전은 오른쪽 위에서 날아와 손잡이 틈에 옆으로 서며 사라진다 */
@keyframes lab387-m-coin {
    0% { opacity: 0; transform: translate(112px, -92px) rotate(-40deg) scaleX(1); animation-timing-function: cubic-bezier(0.35, 0, 0.75, 0.55); }
    14% { opacity: 1; }
    72% { opacity: 1; transform: translate(0, -4px) rotate(10deg) scaleX(1); animation-timing-function: ease-in; }
    100% { opacity: 0; transform: translate(0, 2px) rotate(0deg) scaleX(0.08); }
}
${machine("lever")}
${machine("coin")}

/* ---- 캡슐 딸깍(${OPEN_MS}ms) — 동글이 들썩이다 열리고 굿즈 카드가 튀어나온다 ---- */
.lab387-o-body, .lab387-o-f0, .lab387-o-f1, .lab387-o-f2, .lab387-o-card { opacity: 0; }
.lab387-o-wiggle { transform-origin: 50% 82%; }
${on("open")} .lab387-o-body { animation: lab387-o-in ${slow(OPEN_BEATS.inMs)} cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
${on("open")} .lab387-o-wiggle { animation: lab387-o-wiggle ${slow(OPEN_MS)} linear both; }
${on("open")} .lab387-o-f0 { animation: lab387-o-f0 ${slow(OPEN_MS)} step-end both; }
${on("open")} .lab387-o-f1 { animation: lab387-o-f1 ${slow(OPEN_MS)} step-end both; }
${on("open")} .lab387-o-f2 { animation: lab387-o-f2 ${slow(OPEN_MS)} step-end both; }
${on("open")} .lab387-o-card { animation: lab387-o-card ${slow(OPEN_BEATS.cardMs)} cubic-bezier(0.2, 0.8, 0.3, 1) ${slow(OPEN_BEATS.openAt)} both; }
${on("open")} .lab387-g-sound { animation: lab387-word ${slow(300)} ease-out ${slow(OPEN_BEATS.soundAt)} both; }
@keyframes lab387-o-in {
    0% { opacity: 0; transform: translateY(18px) scale(0.6); }
    100% { opacity: 1; transform: none; }
}
@keyframes lab387-o-card {
    0% { opacity: 0; transform: translateX(-50%) translateY(26px) scale(0.35) rotate(-6deg); }
    18% { opacity: 1; }
    62% { opacity: 1; transform: translateX(-50%) translateY(-104px) scale(1.1) rotate(3deg); }
    100% { opacity: 1; transform: translateX(-50%) translateY(-92px) scale(1) rotate(-2deg); }
}
${openFrames()}

/* ---- 데굴 담기(${ROLL_MS}ms) — 동글이 굴러와 더미 옆에 멈춘다 ---- */
.lab387-r-capsule { opacity: 0; }
.lab387-r-heap { transform-origin: 50% 100%; }
.lab387-r-count-new { opacity: 0; }
${on("roll")} .lab387-r-capsule { animation: lab387-r-roll ${slow(ROLL_MS - ROLL_BEATS.rollAt)} linear ${slow(ROLL_BEATS.rollAt)} both; }
${on("roll")} .lab387-r-heap { animation: lab387-r-heap ${slow(ROLL_MS - ROLL_BEATS.hitAt)} ease-out ${slow(ROLL_BEATS.hitAt)} both; }
${on("roll")} .lab387-r-count-old { animation: lab387-r-count-out ${slow(160)} linear ${slow(ROLL_BEATS.countAt)} both; }
${on("roll")} .lab387-r-count-new { animation: lab387-r-count-in ${slow(160)} linear ${slow(ROLL_BEATS.countAt)} both; }
${on("roll")} .lab387-g-lead { animation: lab387-word ${slow(300)} ease-out ${slow(ROLL_BEATS.leadAt)} both; }
${on("roll")} .lab387-g-sound { animation: lab387-word ${slow(300)} ease-out ${slow(ROLL_BEATS.soundAt)} both; }
@keyframes lab387-r-roll {
    0% { opacity: 0; transform: translate(250px, 0) rotate(0deg); animation-timing-function: ease-out; }
    4% { opacity: 1; transform: translate(240px, 0) rotate(-24deg); animation-timing-function: cubic-bezier(0.3, 0.6, 0.5, 1); }
    18% { transform: translate(190px, -7px) rotate(-190deg); }
    32% { transform: translate(136px, 0) rotate(-350deg); }
    46% { transform: translate(84px, -5px) rotate(-510deg); }
    60% { transform: translate(34px, 0) rotate(-650deg); animation-timing-function: ease-out; }
    ${pct(ROLL_BEATS.hitAt - ROLL_BEATS.rollAt, ROLL_MS - ROLL_BEATS.rollAt)} { opacity: 1; transform: translate(0, 0) rotate(-720deg); animation-timing-function: ease-out; }
    80% { transform: translate(6px, 0) rotate(-705deg); animation-timing-function: ease-in-out; }
    90%, 100% { opacity: 1; transform: translate(0, 0) rotate(-720deg); }
}
@keyframes lab387-r-heap {
    0% { transform: none; }
    22% { transform: translateX(-5px) rotate(-1.6deg); }
    52% { transform: translateX(3px) rotate(1deg); }
    100% { transform: none; }
}
@keyframes lab387-r-count-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes lab387-r-count-in { from { opacity: 0; } to { opacity: 1; } }

/* ---- 연속 등록(${QUICK_MS}ms) — 빠른 등록 칸에서 한 칸이 차는 모습. 앞의 움직임이 끝나기를 기다리지 않는다 ---- */
[data-reduced="no"][data-motion="lever"] .lab387-qtile { animation: lab387-q-capsule ${slow(QUICK_MS)} both; }
[data-reduced="no"][data-motion="coin"] .lab387-qtile { animation: lab387-q-coin ${slow(QUICK_MS)} both; }
[data-reduced="no"][data-motion="open"] .lab387-qtile { animation: lab387-q-open ${slow(QUICK_MS)} both; }
[data-reduced="no"][data-motion="roll"] .lab387-qtile { animation: lab387-q-rolling ${slow(QUICK_MS)} both; }
/* 툭 떨어져 한 번 튄다 */
@keyframes lab387-q-capsule {
    0% { opacity: 0; transform: translateY(-22px) rotate(-30deg); animation-timing-function: ease-in; }
    55% { opacity: 1; transform: translateY(2px) rotate(8deg); animation-timing-function: ease-out; }
    78% { transform: translateY(-3px) rotate(-3deg); animation-timing-function: ease-in; }
    100% { opacity: 1; transform: none; }
}
/* 동전처럼 옆으로 서서 돌며 들어온다 */
@keyframes lab387-q-coin {
    0% { opacity: 0; transform: translateY(-16px) scaleX(0.1); }
    60% { opacity: 1; transform: translateY(1px) scaleX(1.12); }
    100% { opacity: 1; transform: none; }
}
/* 딸깍 열리듯 튀어나온다 */
@keyframes lab387-q-open {
    0% { opacity: 0; transform: scale(0.35) rotate(-10deg); }
    50% { opacity: 1; transform: scale(1.2) rotate(4deg); }
    75% { transform: scale(0.94) rotate(-2deg); }
    100% { opacity: 1; transform: none; }
}
/* 데굴데굴 굴러와 멈춘다 */
@keyframes lab387-q-rolling {
    0% { opacity: 0; transform: translateX(26px) rotate(260deg); }
    30% { opacity: 1; }
    100% { opacity: 1; transform: none; }
}
`;
