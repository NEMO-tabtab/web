import { AUTO_DROP_DELAY, AUTO_TURN_MS, DROP_MS, HAND_DROP_DELAY } from "@/lib/handleTurn/beats";

/*
 * 가챠에 들러 손잡이를 돌리는 시험(#505)의 움직임. 이 시험 화면에서만 쓰므로 globals.css 에 두지 않고 여기에 둔다
 * (앱에 붙일 때 필요한 것만 globals.css 로 옮기고 이 파일은 시험 화면과 함께 지운다 — docs/experiments.md E5).
 *
 * - 캡슐이 떨어지는 움직임과 혼자 도는 움직임은 앱의 것(globals.css 의 gacha-drop · gacha-turn · gacha-shake)을 그대로 쓴다.
 *   그래서 '지금'과 '바꾸면'이 같은 그림, 같은 캡슐 움직임이고 다른 것은 손잡이를 누가 돌리느냐뿐이다.
 * - 박자(ms)는 lib/handleTurn/beats.ts 의 값이다. 소리와 진동이 같은 박자에 나오게 한다.
 * - transform·opacity 만 움직인다. 움직임은 가장 바깥 상자의 data-reduced="no" 일 때만 돈다.
 */
export const LAB_CSS = `
/* ---- 캡슐: 손으로 돌려서 나올 때(hand)와 혼자 돌 때(auto) ---- */
.lab505-capsule { opacity: 0; }
[data-run="hand"] .lab505-capsule { animation: gacha-drop ${DROP_MS}ms linear ${HAND_DROP_DELAY}ms both; }
[data-run="auto"] .lab505-capsule { animation: gacha-drop ${DROP_MS}ms linear ${AUTO_DROP_DELAY}ms both; }
[data-run="auto"] .lab505-handle { animation: gacha-turn ${AUTO_TURN_MS}ms cubic-bezier(0.3, 0.7, 0.4, 1) both; }
[data-run="auto"] .lab505-body { animation: gacha-shake ${AUTO_TURN_MS}ms linear both; }
/* 움직임 줄이기: 돌지 않고 캡슐이 나와 멈춘 모습만 보여 준다 */
[data-reduced="yes"] [data-run="hand"] .lab505-capsule,
[data-reduced="yes"] [data-run="auto"] .lab505-capsule {
    animation: none;
    opacity: 1;
    transform: translate(calc(var(--gacha-dx) - var(--gacha-roll)), var(--gacha-dy)) rotate(-170deg);
}
[data-reduced="yes"] [data-run="auto"] .lab505-handle,
[data-reduced="yes"] [data-run="auto"] .lab505-body { animation: none; }

/* ---- 소리말 — 소리가 나는 자리에 글자로도 보인다(결정 기록 0008) ---- */
.lab505-word { animation: lab505-word 760ms ease-out both; }
@keyframes lab505-word {
    0% { opacity: 0; transform: translate(-50%, 4px) scale(0.8); }
    25% { opacity: 1; transform: translate(-50%, 0) scale(1.12); }
    100% { opacity: 0; transform: translate(-50%, -14px) scale(1); }
}
[data-reduced="yes"] .lab505-word { animation: lab505-word-still 760ms linear both; }
@keyframes lab505-word-still {
    0%, 70% { opacity: 1; transform: translate(-50%, 0); }
    100% { opacity: 0; transform: translate(-50%, 0); }
}

/* ---- 크레딧(동전) — 오른쪽 위에서 날아와 손잡이 가운데 틈에 옆으로 서며 들어간다 ---- */
.lab505-coin { opacity: 0; }
.lab505-coin[data-fly="on"] { animation: lab505-coin 330ms linear both; }
[data-reduced="yes"] .lab505-coin[data-fly="on"] { animation: none; opacity: 0; }
@keyframes lab505-coin {
    0% { opacity: 0; transform: translate(112px, -92px) rotate(-40deg) scaleX(1); animation-timing-function: cubic-bezier(0.35, 0, 0.75, 0.55); }
    14% { opacity: 1; }
    72% { opacity: 1; transform: translate(0, -4px) rotate(10deg) scaleX(1); animation-timing-function: ease-in; }
    100% { opacity: 0; transform: translate(0, 2px) rotate(0deg) scaleX(0.08); }
}

/* ---- 돌리는 방향 안내 — 점선이 시계 방향으로 흐른다 ---- */
.lab505-hint path { stroke-dasharray: 9 8; animation: lab505-march 1.1s linear infinite; }
@keyframes lab505-march { to { stroke-dashoffset: -34; } }
[data-reduced="yes"] .lab505-hint path { animation: none; }

/* ---- 결과 카드 ---- */
.lab505-pop { animation: lab505-pop 380ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
@keyframes lab505-pop {
    0% { opacity: 0; transform: translateY(14px) scale(0.8) rotate(-3deg); }
    60% { opacity: 1; transform: translateY(-4px) scale(1.04) rotate(1deg); }
    100% { opacity: 1; transform: none; }
}
[data-reduced="yes"] .lab505-pop { animation: none; }
`;
