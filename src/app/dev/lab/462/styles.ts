import { HOLD_MS } from "./longPress";

/*
 * 꾹 누르기 시험(#462)의 움직임. 이 시험 화면에서만 쓰므로 globals.css 에 두지 않는다
 * (앱에 붙이면 필요한 것만 옮기고 이 파일은 시험 화면과 함께 지운다 — docs/experiments.md E5).
 * 움직이는 것은 transform·opacity 와 빛 띠의 위치뿐이다. 움직임 줄이기에서는 모두 멈춘다.
 */
export const LIFT_CSS = `
/* 누르고 있는 동안 손가락 둘레에 차오르는 고리 */
.lift462-ring {
    position: absolute; width: 84px; height: 84px; margin: -42px 0 0 -42px; border-radius: 9999px;
    border: 3px solid var(--color-paper);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-ink) 45%, transparent);
    pointer-events: none; animation: lift462-ring ${HOLD_MS}ms linear both;
}
@keyframes lift462-ring { from { transform: scale(0.35); opacity: 0.3; } to { transform: scale(1); opacity: 1; } }
/* 모양을 기다리는 동안 */
.lift462-wait { animation: lift462-wait 650ms ease-in-out infinite alternate; }
@keyframes lift462-wait { from { transform: scale(0.55); opacity: 0.55; } to { transform: scale(0.85); opacity: 1; } }

/* 물건이 살짝 튀어 오르며 그림자를 얻는다 */
.lift462-pop {
    filter: drop-shadow(0 12px 16px rgb(0 0 0 / 0.45));
    animation: lift462-pop 460ms cubic-bezier(0.2, 1.7, 0.4, 1) both;
}
@keyframes lift462-pop { from { transform: scale(1); } to { transform: scale(1.07); } }

/* 떠오른 직후 빛이 한 번 스친다. 물건 모양 밖은 mask 로 가린다 */
.lift462-shine { position: absolute; inset: 0; overflow: hidden; -webkit-mask-size: 100% 100%; mask-size: 100% 100%; }
.lift462-shine::before {
    content: ""; position: absolute; top: -15%; bottom: -15%; left: -80%; width: 55%; transform: skewX(-20deg);
    background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.95), transparent);
    animation: lift462-shine 950ms 160ms ease-in-out both;
}
@keyframes lift462-shine { from { left: -80%; } to { left: 135%; } }

@media (prefers-reduced-motion: reduce) {
    .lift462-ring, .lift462-wait { animation: none; }
    .lift462-pop { animation: none; transform: scale(1.04); }
    .lift462-shine::before { content: none; }
}
`;
