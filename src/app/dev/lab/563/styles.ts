/*
 * 파일을 받는 동안 네모 상자를 치는 시험(#563)의 움직임. 이 시험 화면에서만 쓰므로 globals.css 에 두지 않고 여기에 둔다
 * (앱에 붙이면 쓰는 것만 옮기고 이 파일은 시험 화면과 함께 지운다 — docs/experiments.md E5).
 *
 * - 움직이는 것은 transform·opacity 뿐이다. 레이아웃을 흔들지 않는다.
 * - 움직임은 data-reduced="no" 일 때만 돈다. 움직임 줄이기에서는 표정만 바뀐다.
 * - 치는 움직임은 왼쪽(l)·오른쪽(r)을 번갈아 쓴다. 이름이 바뀌어야 같은 움직임이 처음부터 다시 돈다.
 */
export const LAB_CSS = `
.lab563-box { transform-origin: 50% 92%; }

/* 받는 동안 조는 숨 */
[data-reduced="no"] .lab563-box[data-look="sleep"] {
    animation: lab563-breathe 2400ms ease-in-out infinite;
}
@keyframes lab563-breathe {
    0%, 100% { transform: scale(1, 1); }
    50% { transform: scale(1.02, 0.985); }
}

/* 치면 찌그러졌다 튕기며 흔들린다 (320ms) */
[data-reduced="no"] .lab563-box[data-hit="l"] { animation: lab563-hit-l 320ms cubic-bezier(0.3, 0.7, 0.4, 1) both; }
[data-reduced="no"] .lab563-box[data-hit="r"] { animation: lab563-hit-r 320ms cubic-bezier(0.3, 0.7, 0.4, 1) both; }
@keyframes lab563-hit-l {
    0% { transform: none; }
    22% { transform: scale(1.12, 0.84) rotate(-3deg); }
    52% { transform: translateY(-10px) scale(0.95, 1.06) rotate(2deg); }
    78% { transform: translateY(0) scale(1.03, 0.97) rotate(-1deg); }
    100% { transform: none; }
}
@keyframes lab563-hit-r {
    0% { transform: none; }
    22% { transform: scale(1.12, 0.84) rotate(3deg); }
    52% { transform: translateY(-10px) scale(0.95, 1.06) rotate(-2deg); }
    78% { transform: translateY(0) scale(1.03, 0.97) rotate(1deg); }
    100% { transform: none; }
}

/* 다 받으면 뚜껑이 열리듯 한 번 튀어 오른다 (560ms) */
[data-reduced="no"] .lab563-box[data-look="open"] {
    animation: lab563-open 560ms cubic-bezier(0.2, 0.9, 0.3, 1.3) both;
}
@keyframes lab563-open {
    0% { transform: scale(0.9, 1.08); }
    40% { transform: translateY(-16px) scale(1.06, 0.96); }
    70% { transform: translateY(0) scale(0.98, 1.02); }
    100% { transform: none; }
}

/* 크레딧이 하나 늘면 '+1'이 조용히 떠올랐다 사라진다 (900ms) */
.lab563-plus { opacity: 0; }
[data-reduced="no"] .lab563-plus { animation: lab563-plus 900ms ease-out both; }
[data-reduced="yes"] .lab563-plus { animation: lab563-plus-still 900ms linear both; }
@keyframes lab563-plus {
    0% { opacity: 0; transform: translateY(6px) scale(0.8); }
    18% { opacity: 1; transform: translateY(0) scale(1.1); }
    70% { opacity: 1; transform: translateY(-22px) scale(1); }
    100% { opacity: 0; transform: translateY(-30px) scale(1); }
}
@keyframes lab563-plus-still {
    0%, 80% { opacity: 1; }
    100% { opacity: 0; }
}

/* 크레딧 칸이 하나 찰 때 */
[data-reduced="no"] .lab563-dot[data-fresh="yes"] { animation: lab563-dot 420ms cubic-bezier(0.2, 0.9, 0.3, 1.4) both; }
@keyframes lab563-dot {
    0% { transform: scale(0.4); }
    60% { transform: scale(1.25); }
    100% { transform: scale(1); }
}

.lab563-bar { transition: width 200ms linear; }
[data-reduced="yes"] .lab563-bar { transition: none; }
`;
