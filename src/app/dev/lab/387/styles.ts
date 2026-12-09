/*
 * 저장하는 순간의 움직임 시험(#387)의 움직임. 이 시험 화면에서만 쓰므로 globals.css 에 두지 않고 여기에 둔다
 * (앱에 붙일 움직임을 정하면 그것만 globals.css 로 옮기고 이 파일은 시험 화면과 함께 지운다 — docs/experiments.md E5).
 *
 * - 움직이는 것은 transform·opacity 와 SVG 선 그리기(stroke-dashoffset)뿐이다. 레이아웃을 흔들지 않는다.
 * - 모든 시간은 `--lab-slow`(1 또는 4)를 곱한다. 느리게 보기에서 장면을 눈으로 볼 수 있게 한다.
 * - 움직임은 data-reduced="no" 일 때만 돈다. 움직임 줄이기에서는 짧은 표시(.lab387-still)만 보인다.
 * - 저장을 누르면 data-run="on" 이 되고, 처음으로 돌아가면 "off" 가 되어 처음 모습으로 돌아온다.
 *   움직임의 선택자는 phase(저장 중·머무름·넘어가기)가 아니라 data-run 에 건다 — 단계가 바뀌어도 움직임이 다시 시작하지 않게.
 */
export const LAB_CSS = `
.lab387-stage { --lab-slow: 1; }

/* ---- 도장 꾹 (640ms) ---- */
.lab387-stamp { opacity: 0; }
.lab387-oof { opacity: 0; }
[data-reduced="no"][data-run="on"][data-motion="stamp"] .lab387-stamp {
    animation: lab387-stamp-drop calc(640ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="stamp"] .lab387-card {
    animation: lab387-card-press calc(640ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="stamp"] .lab387-oof {
    animation: lab387-oof calc(640ms * var(--lab-slow)) both;
}
@keyframes lab387-stamp-drop {
    0% { opacity: 0; transform: translateY(-96px) scale(1.5) rotate(-16deg); animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.5); }
    34% { opacity: 1; }
    52% { opacity: 1; transform: translateY(0) scale(0.9) rotate(-8deg); animation-timing-function: ease-out; }
    70% { transform: translateY(0) scale(1.05) rotate(-5deg); animation-timing-function: ease-in-out; }
    100% { opacity: 1; transform: translateY(0) scale(1) rotate(-4deg); }
}
@keyframes lab387-card-press {
    0%, 48% { transform: none; }
    56% { transform: translateY(3px) scaleY(0.965); }
    74% { transform: translateY(-1px); }
    100% { transform: none; }
}
@keyframes lab387-oof {
    0%, 52% { opacity: 0; transform: translateY(4px) scale(0.8); }
    62% { opacity: 1; transform: translateY(0) scale(1.15); }
    100% { opacity: 1; transform: translateY(-4px) scale(1); }
}

/* ---- 차곡 (620ms) — 카드가 아래의 더미 위로 내려앉는다 ---- */
.lab387-card { --lab-fly-dy: 200px; --lab-fly-scale: 0.44; transform-origin: 50% 50%; }
.lab387-count-new { opacity: 0; }
.lab387-chakok { opacity: 0; }
[data-reduced="no"][data-run="on"][data-motion="stack"] .lab387-card {
    animation: lab387-card-fly calc(620ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="stack"] .lab387-pile {
    animation: lab387-pile-bump calc(620ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="stack"] .lab387-count-old {
    animation: lab387-count-out calc(620ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="stack"] .lab387-count-new {
    animation: lab387-count-in calc(620ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="stack"] .lab387-chakok {
    animation: lab387-oof calc(620ms * var(--lab-slow)) both;
}
@keyframes lab387-card-fly {
    0% { transform: translateY(0) scale(1) rotate(0deg); animation-timing-function: ease-out; }
    16% { transform: translateY(-8px) scale(1.03) rotate(-1.5deg); animation-timing-function: cubic-bezier(0.55, 0.05, 0.85, 0.45); }
    64% { transform: translateY(var(--lab-fly-dy)) scale(var(--lab-fly-scale)) rotate(-4deg); animation-timing-function: ease-out; }
    78% { transform: translateY(calc(var(--lab-fly-dy) + 6px)) scale(var(--lab-fly-scale)) rotate(-2deg); animation-timing-function: ease-in-out; }
    100% { transform: translateY(var(--lab-fly-dy)) scale(var(--lab-fly-scale)) rotate(-3deg); }
}
@keyframes lab387-pile-bump {
    0%, 62% { transform: translateY(0); }
    74% { transform: translateY(4px); }
    100% { transform: translateY(0); }
}
@keyframes lab387-count-out { 0%, 62% { opacity: 1; } 70%, 100% { opacity: 0; } }
@keyframes lab387-count-in { 0%, 62% { opacity: 0; } 72%, 100% { opacity: 1; } }

/* ---- 체크 슥 (480ms) ---- */
.lab387-check-layer { opacity: 0; pointer-events: none; }
.lab387-check-circle { stroke-dasharray: 139; stroke-dashoffset: 139; }
.lab387-check-tick { stroke-dasharray: 46; stroke-dashoffset: 46; }
.lab387-check-fill { opacity: 0; }
.lab387-check-label { opacity: 0; }
[data-reduced="no"][data-run="on"][data-motion="check"] .lab387-check-layer {
    animation: lab387-layer-in calc(120ms * var(--lab-slow)) ease-out both;
}
[data-reduced="no"][data-run="on"][data-motion="check"] .lab387-check-circle {
    animation: lab387-draw calc(260ms * var(--lab-slow)) cubic-bezier(0.3, 0.7, 0.4, 1) calc(40ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="check"] .lab387-check-fill {
    animation: lab387-layer-in calc(120ms * var(--lab-slow)) ease-out calc(220ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="check"] .lab387-check-tick {
    animation: lab387-draw calc(190ms * var(--lab-slow)) cubic-bezier(0.3, 0.7, 0.4, 1) calc(210ms * var(--lab-slow)) both;
}
[data-reduced="no"][data-run="on"][data-motion="check"] .lab387-check-label {
    animation: lab387-label-in calc(160ms * var(--lab-slow)) ease-out calc(320ms * var(--lab-slow)) both;
}
@keyframes lab387-layer-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes lab387-draw { to { stroke-dashoffset: 0; } }
@keyframes lab387-label-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

/* ---- 네모 끄덕 — 장면은 화면 코드가 초당 8장으로 바꾼다. 여기서는 바탕과 소리말만 ---- */
.lab387-nod-layer { opacity: 0; pointer-events: none; }
.lab387-nod-sound { opacity: 0; }
[data-reduced="no"][data-run="on"][data-motion="nod"] .lab387-nod-layer {
    animation: lab387-layer-in calc(120ms * var(--lab-slow)) ease-out both;
}
[data-reduced="no"][data-run="on"][data-motion="nod"] .lab387-nod-sound {
    animation: lab387-oof calc(625ms * var(--lab-slow)) both;
}

/* ---- 움직임 줄이기 — 움직임 없이 짧은 표시 ---- */
.lab387-still { display: none; }
[data-reduced="yes"][data-run="on"][data-phase="holding"] .lab387-still { display: flex; }

/* ---- 이전 화면으로 넘어가기 ---- */
[data-phase="leaving"][data-leave="slide"] .lab387-form {
    animation: lab387-form-out calc(240ms * var(--lab-slow)) cubic-bezier(0.4, 0, 1, 1) both;
}
[data-phase="leaving"][data-leave="slide"] .lab387-list {
    animation: lab387-list-in calc(240ms * var(--lab-slow)) cubic-bezier(0.2, 0.7, 0.3, 1) both;
}
[data-phase="leaving"][data-leave="fade"] .lab387-form {
    animation: lab387-fade-out calc(180ms * var(--lab-slow)) ease-in both;
}
[data-phase="done"] .lab387-form { visibility: hidden; }
[data-reduced="no"]:not([data-motion="none"])[data-phase="done"] .lab387-newrow {
    animation: lab387-row-new calc(1400ms * var(--lab-slow)) ease-out both;
}
@keyframes lab387-form-out { to { transform: translateX(104%); } }
@keyframes lab387-list-in { from { transform: translateX(-14%); opacity: 0.55; } to { transform: none; opacity: 1; } }
@keyframes lab387-fade-out { to { opacity: 0; } }
@keyframes lab387-row-new { from { background-color: rgb(var(--color-cheek) / 0.6); } to { background-color: rgb(var(--color-cheek) / 0); } }

/* ---- 연속 등록 (250ms) ---- */
[data-reduced="no"][data-motion="stamp"] .lab387-qmark { animation: lab387-q-stamp calc(250ms * var(--lab-slow)) both; }
[data-reduced="no"][data-motion="stack"] .lab387-qtile { animation: lab387-q-drop calc(250ms * var(--lab-slow)) both; }
[data-reduced="no"][data-motion="check"] .lab387-qtick { animation: lab387-draw calc(250ms * var(--lab-slow)) ease-out both; }
[data-reduced="no"][data-motion="nod"] .lab387-qtile { animation: lab387-q-nod calc(250ms * var(--lab-slow)) steps(3) both; }
.lab387-qtick { stroke-dasharray: 22; stroke-dashoffset: 22; }
[data-motion="none"] .lab387-qtick, [data-reduced="yes"] .lab387-qtick { stroke-dashoffset: 0; }
@keyframes lab387-q-stamp {
    0% { opacity: 0; transform: scale(1.7) rotate(-14deg); }
    60% { opacity: 1; transform: scale(0.92) rotate(-6deg); }
    100% { opacity: 1; transform: scale(1) rotate(-4deg); }
}
@keyframes lab387-q-drop {
    0% { opacity: 0; transform: translateY(-18px); }
    62% { opacity: 1; transform: translateY(2px); }
    100% { opacity: 1; transform: none; }
}
@keyframes lab387-q-nod {
    0% { transform: translateY(0); }
    50% { transform: translateY(-5px) rotate(-6deg); }
    100% { transform: none; }
}

/* 기기가 움직임 줄이기를 켜 두었으면 어떤 경우에도 돌지 않게 한 번 더 막는다 */
@media (prefers-reduced-motion: reduce) {
    .lab387-stage *, .lab387-quick * { animation: none !important; }
}
`;
