import type { CSSProperties } from "react";

import { NemoCapsule } from "@/components/nemo/NemoCapsule";
import type { CapsuleExpressionId } from "@/lib/nemo/capsule";

import LabMachine from "./LabMachine";
import { isMachineMotion, motionInfo, type MotionId } from "./motions";

/*
 * 가챠 뽑기에서 따온 움직임(#387)의 장면. 그림은 앱에 있는 것(기계의 정면 그림, 캡슐 친구 동글)을 쓰고,
 * 움직임은 모두 CSS 다(gachaStyles.ts) — 느리게 보기·움직임 줄이기를 다른 움직임과 같은 방식으로 따른다.
 * 장면은 무대 위에 얹는 층(.lab387-g-layer) 하나이고, 저장 화면의 카드와 버튼은 그 아래에 그대로 있다.
 */

/** 동글의 세 모습을 겹쳐 놓고 CSS 가 시각에 맞춰 하나씩 보여 준다 — 표정이 끊어서 바뀐다(네모 끄덕과 같은 결) */
const OPEN_FRAMES: readonly { id: "f0" | "f1" | "f2"; expression: CapsuleExpressionId }[] = [
    { id: "f0", expression: "base" },
    { id: "f1", expression: "bounce" },
    { id: "f2", expression: "pop" },
];

const MACHINE_PX = 262;
const CAPSULE_PX = 112;
const ROLL_PX = 76;

/** 더미에 쌓인 캡슐 — 기계에서 나오는 캡슐과 같은 결(위는 종이색, 아래는 옅은 면) */
function HeapCapsule({ size = 44 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="-22 -22 44 44" fill="none" aria-hidden="true">
            <g filter="url(#rough-line-sm)" strokeLinecap="round" strokeLinejoin="round">
                <circle r="18" fill="var(--color-paper)" />
                <path d="M-18 0 A18 18 0 0 0 18 0 Z" fill="var(--color-cream)" />
                <circle r="18" stroke="var(--color-ink)" strokeWidth="2.4" />
                <path d="M-18 0 H18" stroke="var(--color-ink)" strokeWidth="1.6" />
            </g>
        </svg>
    );
}

function Word({ kind, children, className }: { kind: "lead" | "sound"; children: string; className: string }) {
    return (
        <span className={`lab387-g-${kind} absolute z-20 font-display text-lg ${className}`} aria-hidden="true">
            {children}
        </span>
    );
}

/** 레버 돌려 툭 · 동전 넣고 돌려 툭 — 기계 그림 */
function MachineScene({ coin, lead, sound }: { coin: boolean; lead?: string; sound: string | null }) {
    return (
        <div className="absolute inset-0">
            {/* 그림의 상자는 캡슐이 굴러가 멈추는 왼쪽 자리까지 담고 있어서, 상자를 가운데에 놓으면 기계는 조금 오른쪽에 선다 */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                <LabMachine size={MACHINE_PX} coin={coin} />
            </div>
            {lead && (
                <Word kind="lead" className="right-[22px] top-[92px]">
                    {lead}
                </Word>
            )}
            {sound && (
                <Word kind="sound" className="bottom-[26px] left-[26px]">
                    {sound}
                </Word>
            )}
        </div>
    );
}

/** 캡슐 딸깍 — 동글이 들썩이다 열리고 굿즈 카드가 튀어나온다 */
function OpenScene({ sound }: { sound: string | null }) {
    return (
        <div className="absolute inset-0">
            {/* 카드는 캡슐 뒤에서 올라온다 — 그릇이 아랫부분을 가려서 캡슐 안에서 나오는 것으로 보인다 */}
            <div className="lab387-o-card sticker absolute left-1/2 top-[184px] z-0 flex h-[72px] w-[184px] -translate-x-1/2 items-center gap-2 rounded-nemo bg-paper p-2">
                <span className="flex size-[48px] shrink-0 items-center justify-center rounded-lg bg-cream text-ink">
                    <svg
                        width="32"
                        height="32"
                        viewBox="0 0 40 40"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                    >
                        <circle cx="20" cy="20" r="13" />
                        <path d="M7 20h26" />
                        <path d="M24 12.5q3 1.5 4 4.5" />
                    </svg>
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">아크릴 키링</span>
                    <span className="block text-xs text-ink-soft">새 굿즈</span>
                </span>
            </div>
            {/* 가운데 맞춤은 바깥 상자가 맡는다 — 움직이는 상자에 가운데 맞춤을 걸면 움직임이 그 자리를 덮어쓴다 */}
            <div className="absolute left-1/2 top-[158px] z-10 -translate-x-1/2">
                <div className="lab387-o-body">
                    <div className="lab387-o-wiggle relative" style={{ width: CAPSULE_PX, height: CAPSULE_PX }}>
                        {OPEN_FRAMES.map((frame) => (
                            <span key={frame.id} className={`lab387-o-${frame.id} absolute inset-0`}>
                                <NemoCapsule expression={frame.expression} size={CAPSULE_PX} />
                            </span>
                        ))}
                    </div>
                </div>
            </div>
            {sound && (
                <Word kind="sound" className="right-[44px] top-[150px]">
                    {sound}
                </Word>
            )}
        </div>
    );
}

/** 데굴 담기 — 동글이 굴러와 더미 옆에 멈추고 개수가 늘어난다 */
function RollScene({ lead, sound }: { lead?: string; sound: string | null }) {
    // 더미의 자리(왼쪽 아래 두 개와 그 위 하나) — 바닥에서 잰 px
    const heap = [
        { left: 40, bottom: 0 },
        { left: 82, bottom: 0 },
        { left: 61, bottom: 36 },
    ];
    return (
        // 장면의 높이가 무대보다 작아서 위로 올려 가운데에 맞춘다 — 움직이지 않는 바깥 상자라 움직임과 겹치지 않는다
        <div className="absolute inset-0 -translate-y-[44px]">
            <div className="absolute inset-x-6 bottom-[64px] h-0 border-t-2 border-dashed border-ink/25" />
            <div className="lab387-r-heap absolute bottom-[66px] left-[34px] h-[84px] w-[136px]">
                {heap.map((spot, index) => (
                    <span key={index} className="absolute" style={{ left: spot.left, bottom: spot.bottom }}>
                        <HeapCapsule />
                    </span>
                ))}
            </div>
            <div
                className="lab387-r-capsule absolute bottom-[60px] left-[128px]"
                style={{ width: ROLL_PX, height: ROLL_PX } as CSSProperties}
            >
                <NemoCapsule expression="base" size={ROLL_PX} />
            </div>
            <span className="absolute bottom-[34px] left-[34px] w-[136px] text-center text-xs text-ink-soft">
                <span className="lab387-r-count-old">내 물건 3개</span>
                <span className="lab387-r-count-new absolute inset-x-0">내 물건 4개</span>
            </span>
            {lead && (
                <Word kind="lead" className="right-[26px] top-[96px]">
                    {lead}
                </Word>
            )}
            {sound && (
                <Word kind="sound" className="bottom-[116px] left-[188px]">
                    {sound}
                </Word>
            )}
        </div>
    );
}

/** 무대 위에 얹는 층 — 가챠 움직임을 고르면 이 층이 저장 화면을 덮고 장면이 돈다 */
export default function GachaLayer({ motion }: { motion: MotionId }) {
    const info = motionInfo(motion);
    return (
        <div
            className="lab387-g-layer absolute inset-x-0 bottom-[84px] top-[40px] z-10 overflow-hidden bg-paper/95"
            aria-hidden="true"
        >
            {isMachineMotion(motion) && <MachineScene coin={motion === "coin"} lead={info.lead} sound={info.sound} />}
            {motion === "open" && <OpenScene sound={info.sound} />}
            {motion === "roll" && <RollScene lead={info.lead} sound={info.sound} />}
        </div>
    );
}
