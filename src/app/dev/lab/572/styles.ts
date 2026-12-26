/*
 * 크레딧을 보일 자리 시험(#572)의 움직임. 이 시험 화면에서만 쓰므로 globals.css 에 두지 않는다
 * (앱에 붙일 때 고른 것만 globals.css 로 옮기고 이 파일은 시험 화면과 함께 지운다 — docs/experiments.md E5).
 *
 * - 받는 순간의 "+1"은 제자리에서 조금 올라오며 나타나고 그대로 남는다. 튀거나 반짝이지 않는다.
 * - 움직이는 것은 transform·opacity 뿐이다. 움직임 줄이기에서는 움직이지 않고 바로 보인다.
 */
export const LAB_CSS = `
@keyframes lab572-rise {
    0% { opacity: 0; transform: translateY(6px); }
    100% { opacity: 1; transform: translateY(0); }
}
.lab572-rise {
    animation: lab572-rise 360ms ease-out both;
}
@media (prefers-reduced-motion: reduce) {
    .lab572-rise { animation: none; }
}
`;
