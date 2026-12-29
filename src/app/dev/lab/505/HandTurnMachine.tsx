"use client";

import {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent,
    type PointerEvent,
    type Ref,
} from "react";

import { StrokePaths } from "@/components/nemo/NemoSvg";
import {
    AUTO_DROP_DELAY,
    AUTO_TICKS,
    AUTO_TURN_MS,
    DROP_MS,
    HAND_DROP_DELAY,
    IMPACT_AT,
    LAND_AT,
} from "@/lib/handleTurn/beats";
import {
    START_STATE,
    advance,
    detentAngle,
    inDeadZone,
    inHitZone,
    notchTotal,
    pointerAngle,
    progressOf,
    settle,
    step,
    stepDelta,
    type TurnConfig,
    type TurnEvent,
    type TurnState,
} from "@/lib/handleTurn/turn";
import { composeMachinePull } from "@/lib/machine/compose";
import type { MachineModelId } from "@/lib/machine/models";
import type { Stroke } from "@/lib/nemo/types";

import { readTranslate } from "./machineMath";

/** 시험 화면에 세우는 기계 — 앱의 정면 그림 중 한 단짜리. 지금 빠른 등록 뒤의 반응 카드에 나오는 것과 같다 */
const MODEL: MachineModelId = "half-1";

/** 기계가 부모에게 알리는 일. 소리·진동·기록은 부모가 맡는다 */
export type MachineEvent =
    /** 손잡이를 처음 잡았다 */
    | { type: "grab" }
    /** 크레딧이 없어 손잡이가 안 돈다 */
    | { type: "locked" }
    /** 크레딧이 손잡이 틈에 들어갔다 */
    | { type: "coin" }
    /** 손잡이가 한 칸 돌았다(`auto` 는 혼자 도는 것, `back` 은 뒤로 돌린 것) */
    | { type: "tick"; index: number; total: number; last: boolean; back: boolean; auto: boolean }
    /** 캡슐이 나오기 시작한다 */
    | { type: "release"; by: "hand" | "skip" }
    /** 캡슐이 바닥에 닿았다(툭) */
    | { type: "impact" }
    /** 캡슐이 내려앉아 멈췄다(톡) */
    | { type: "land" }
    /** 캡슐 움직임이 끝났다 */
    | { type: "end" };

export interface MachineHandle {
    /** 안 돌려도 넘어가는 길 — 지금처럼 기계가 혼자 돈다 */
    skip(): void;
    /** 크레딧이 들어가는 움직임 */
    insertCoin(): void;
}

export interface HandTurnMachineProps {
    /** 기계의 키(px) */
    size: number;
    config: TurnConfig;
    /** 움직임 줄이기(기기 설정이거나 시험 화면에서 켠 것) */
    reduced: boolean;
    /** 크레딧을 넣기 전이라 손잡이가 걸려 안 돈다 */
    locked: boolean;
    /** 소리말(드르륵·툭 같은 글자)을 띄우는가 */
    showWords: boolean;
    onEvent: (event: MachineEvent) => void;
}

interface LayerProps {
    strokes: readonly Stroke[];
    viewBox: string;
    width: number;
    height: number;
    filter: string;
    /** 층의 자리(캡슐이 나오는 곳) */
    transform?: string;
    groupRef?: Ref<SVGGElement>;
}

/**
 * 한 층을 SVG 하나로 그린다. 움직임은 SVG 밖의 상자(transform)에 걸어서, 손떨림 필터는 한 번만 그리고
 * 그려진 그림을 옮기고 돌린다(#387 시험 화면이 같은 이유로 정한 방식). 손가락을 따라 돌 때 필터를 매번 다시 셈하지 않게 한다.
 */
function Layer({ strokes, viewBox, width, height, filter, transform, groupRef }: LayerProps) {
    return (
        <svg
            width={width}
            height={height}
            viewBox={viewBox}
            aria-hidden="true"
            // 필터의 변위가 획을 캔버스 밖으로 밀어낸다 — 없으면 테두리가 잘린다
            className="absolute left-0 top-0 overflow-visible"
        >
            <g filter={`url(#${filter})`} strokeLinecap="round" strokeLinejoin="round">
                <g transform={transform} ref={groupRef}>
                    <StrokePaths strokes={strokes} />
                </g>
            </g>
        </svg>
    );
}

interface Word {
    id: number;
    text: string;
    x: number;
    y: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * 손으로 돌리는 가챠 기계(#505). 손가락이 손잡이 가운데를 도는 만큼 손잡이가 돌고, 칸의 경계를 지날 때마다 딸깍하고,
 * 정해진 만큼 돌리면 캡슐이 앱의 움직임(gacha-drop)대로 굴러 나온다. 계산은 lib/handleTurn/turn.ts 에 있다.
 * 돌리지 않아도 넘어가는 길(skip)이 늘 있고, 덜 돌리고 놓으면 걸쇠에 걸려 그 자리에 멈춘다(실패가 없다).
 */
export const HandTurnMachine = forwardRef<MachineHandle, HandTurnMachineProps>(function HandTurnMachine(
    { size, config, reduced, locked, showWords, onEvent },
    ref,
) {
    // 그림을 짜는 일이 가볍지 않아 크기가 같으면 다시 짜지 않는다. 그림 위의 자리(px)도 크기가 같으면 같은 값이다
    const geometry = useMemo(() => {
        const pull = composeMachinePull(MODEL, { size });
        const { box, unit, layers } = pull.drawing;
        const scale = size / unit;
        // 그림의 칸 → 이 상자 안의 px
        const at = (point: { x: number; y: number }) => ({
            x: (point.x - box.x) * scale,
            y: (point.y - box.y) * scale,
        });
        const capsule = layers[pull.capsuleLayer];
        const exit = readTranslate(capsule.transform);
        const exitPx = at(exit);
        const dropPx = { x: exitPx.x + pull.travel.x * scale, y: exitPx.y + pull.travel.y * scale };
        return {
            pull,
            scale,
            width: box.width * scale,
            height: box.height * scale,
            viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`,
            at,
            capsule,
            exit,
            // 부품이 `roll = 반지름 × 1.4` 로 준다
            capsuleRadius: (pull.roll / 1.4) * scale,
            dial: at(pull.pivot),
            dropPx,
            restPx: { x: dropPx.x - pull.roll * scale, y: dropPx.y },
        };
    }, [size]);
    const { pull, scale, width, height, viewBox, at, capsule, exit, capsuleRadius, dial, dropPx, restPx } = geometry;
    const { drawing, handleLayer, capsuleLayer, travel, roll, hop, pivot, foot } = pull;
    const { layers } = drawing;
    const origin = (point: { x: number; y: number }) => {
        const px = at(point);
        return `${px.x}px ${px.y}px`;
    };

    const rootRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const handleRef = useRef<HTMLDivElement>(null);
    const handleGroupRef = useRef<SVGGElement>(null);
    const stateRef = useRef<TurnState>(START_STATE);
    const dragRef = useRef<{ id: number; last: number } | null>(null);
    const timers = useRef<number[]>([]);
    const wordId = useRef(0);

    const [run, setRun] = useState<"off" | "hand" | "auto">("off");
    const [coinFly, setCoinFly] = useState(0);
    const [touched, setTouched] = useState(false);
    const [words, setWords] = useState<Word[]>([]);
    const [done, setDone] = useState(0);
    const [handleRadius, setHandleRadius] = useState(size * 0.092);

    const onEventRef = useRef(onEvent);
    useEffect(() => {
        onEventRef.current = onEvent;
    });
    const emit = useCallback((event: MachineEvent) => onEventRef.current(event), []);

    const later = useCallback((ms: number, fn: () => void) => {
        timers.current.push(window.setTimeout(fn, ms));
    }, []);
    useEffect(() => {
        const pending = timers.current;
        return () => {
            pending.splice(0).forEach((id) => window.clearTimeout(id));
        };
    }, []);

    // 손잡이의 실제 크기를 그림에서 잰다(손잡이를 잡는 자리와 가운데의 쓰지 않는 자리를 여기서 정한다)
    useLayoutEffect(() => {
        try {
            const bounds = handleGroupRef.current?.getBBox();
            if (bounds) {
                const radius = (Math.max(bounds.width, bounds.height) / 2) * scale;
                if (radius > 4) setHandleRadius(radius);
            }
        } catch {
            // 그릴 수 없는 환경이면 어림값을 쓴다
        }
    }, [scale, pull]);

    /** 손잡이를 잡는 둥근 자리. 손가락 굵기를 생각해 손잡이보다 넓게 잡고, 너무 넓어 화면 스크롤을 막지는 않게 한다 */
    const hitRadius = clamp(handleRadius * 1.9, 44, 96);
    /** 가운데에 이만큼 가까우면 각도가 흔들려서 쓰지 않는다 */
    const deadRadius = handleRadius * 0.4;

    const say = useCallback(
        (text: string, x: number, y: number) => {
            if (!showWords) return;
            const id = (wordId.current += 1);
            setWords((current) => [...current.slice(-3), { id, text, x, y }]);
            timers.current.push(
                window.setTimeout(() => setWords((current) => current.filter((w) => w.id !== id)), 800),
            );
        },
        [showWords],
    );

    /** 손잡이 그림을 돌린다. `animate` 이면 걸쇠에 걸리듯 부드럽게 */
    const paint = useCallback(
        (state: TurnState, animate: boolean) => {
            const element = handleRef.current;
            if (!element) return;
            const shown = reduced ? state.angle : detentAngle(state.angle, config);
            element.style.transition = animate && !reduced ? "transform 140ms cubic-bezier(0.2, 0.8, 0.3, 1)" : "none";
            element.style.transform = `rotate(${shown}deg)`;
        },
        [config, reduced],
    );

    const apply = useCallback(
        (state: TurnState, animate = false) => {
            stateRef.current = state;
            paint(state, animate);
            const next = progressOf(state, config).done;
            setDone((current) => (current === next ? current : next));
        },
        [config, paint],
    );

    /** 칸을 하나 지날 때 기계가 살짝 기운다 */
    const bump = useCallback(
        (index: number, direction: 1 | -1) => {
            const element = bodyRef.current;
            if (reduced || !element || typeof element.animate !== "function") return;
            const tilt = (index % 2 === 0 ? -1 : 1) * 1.5 * direction;
            element.animate(
                [{ transform: "rotate(0deg)" }, { transform: `rotate(${tilt}deg)` }, { transform: "rotate(0deg)" }],
                { duration: 150, easing: "ease-out" },
            );
        },
        [reduced],
    );

    /** 크레딧이 없어서 걸렸다 — 손잡이가 조금 덜컥거린다 */
    const wiggle = useCallback(() => {
        const element = handleRef.current;
        if (reduced || !element || typeof element.animate !== "function") return;
        element.animate(
            [
                { transform: "rotate(0deg)" },
                { transform: "rotate(-6deg)" },
                { transform: "rotate(4deg)" },
                { transform: "rotate(0deg)" },
            ],
            { duration: 190, easing: "ease-out" },
        );
    }, [reduced]);

    /** 캡슐이 솟아난 때(`delay`)부터의 박자 — 바닥에 닿고(툭), 내려앉아 멈추고(톡), 끝난다 */
    const scheduleDrop = useCallback(
        (delay: number) => {
            const wordY = (point: { y: number }) => point.y - capsuleRadius * 2.4;
            later(delay + IMPACT_AT, () => {
                emit({ type: "impact" });
                say("툭!", dropPx.x, wordY(dropPx));
            });
            later(delay + LAND_AT, () => {
                emit({ type: "land" });
                say("톡", restPx.x, wordY(restPx));
            });
            later(delay + DROP_MS, () => emit({ type: "end" }));
        },
        [later, emit, say, capsuleRadius, dropPx, restPx],
    );

    const releaseByHand = useCallback(() => {
        setRun("hand");
        setTouched(true);
        emit({ type: "release", by: "hand" });
        scheduleDrop(HAND_DROP_DELAY);
    }, [emit, scheduleDrop]);

    const handleTurnEvent = useCallback(
        (event: TurnEvent) => {
            if (event.kind === "release") {
                releaseByHand();
                return;
            }
            const total = notchTotal(config);
            if (event.direction === 1 && event.index === 1)
                say("드르륵", dial.x - handleRadius * 1.8, dial.y - handleRadius * 1.9);
            bump(event.index, event.direction);
            emit({
                type: "tick",
                index: event.index,
                total,
                last: event.last,
                back: event.direction === -1,
                auto: false,
            });
        },
        [config, releaseByHand, say, bump, emit, dial, handleRadius],
    );

    useImperativeHandle(
        ref,
        () => ({
            skip() {
                if (run !== "off") return;
                dragRef.current = null;
                apply(START_STATE);
                setRun("auto");
                setTouched(true);
                emit({ type: "release", by: "skip" });
                AUTO_TICKS.forEach((fraction, i) => {
                    later(Math.round(AUTO_TURN_MS * fraction), () => {
                        if (i === 0) say("드르륵", dial.x - handleRadius * 1.8, dial.y - handleRadius * 1.9);
                        emit({
                            type: "tick",
                            index: i + 1,
                            total: AUTO_TICKS.length,
                            last: i === AUTO_TICKS.length - 1,
                            back: false,
                            auto: true,
                        });
                    });
                });
                scheduleDrop(AUTO_DROP_DELAY);
            },
            insertCoin() {
                setCoinFly((key) => key + 1);
                const arrive = reduced ? 0 : 240;
                later(arrive, () => {
                    say("짤랑", dial.x, dial.y - handleRadius * 2.3);
                    emit({ type: "coin" });
                });
            },
        }),
        [run, apply, emit, later, say, scheduleDrop, reduced, dial, handleRadius],
    );

    const center = () => {
        const rect = rootRef.current?.getBoundingClientRect();
        return { x: (rect?.left ?? 0) + dial.x, y: (rect?.top ?? 0) + dial.y };
    };

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (run !== "off" || stateRef.current.released) return;
        const c = center();
        const dx = event.clientX - c.x;
        const dy = event.clientY - c.y;
        if (!inHitZone(dx, dy, hitRadius)) return;
        if (locked) {
            wiggle();
            emit({ type: "locked" });
            return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { id: event.pointerId, last: pointerAngle(dx, dy) };
        setTouched(true);
        paint(stateRef.current, false);
        emit({ type: "grab" });
    };

    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId) return;
        const c = center();
        const dx = event.clientX - c.x;
        const dy = event.clientY - c.y;
        if (inDeadZone(dx, dy, deadRadius)) return;
        const angle = pointerAngle(dx, dy);
        const delta = stepDelta(drag.last, angle);
        drag.last = angle;
        if (delta === null || delta === 0) return;
        const next = advance(stateRef.current, delta, config);
        apply(next.state);
        next.events.forEach(handleTurnEvent);
    };

    const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
        if (dragRef.current?.id !== event.pointerId) return;
        dragRef.current = null;
        if (stateRef.current.released) return;
        // 손을 떼면 걸쇠에 걸려 지나온 마지막 칸에 멈춘다
        apply(settle(stateRef.current, config), true);
    };

    /** 키보드: 화살표·Enter·Space 로 한 칸씩. 손가락으로 원을 그리기 어려운 사람이 쓴다 */
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const forward = ["ArrowRight", "ArrowDown", "Enter", " "].includes(event.key);
        const backward = ["ArrowLeft", "ArrowUp", "Backspace"].includes(event.key);
        if (!forward && !backward) return;
        event.preventDefault();
        if (run !== "off" || stateRef.current.released) return;
        if (locked) {
            wiggle();
            emit({ type: "locked" });
            return;
        }
        if (stateRef.current.angle === 0 && !touched) emit({ type: "grab" });
        setTouched(true);
        const next = step(stateRef.current, forward ? 1 : -1, config);
        apply(next.state, true);
        next.events.forEach(handleTurnEvent);
    };

    const total = notchTotal(config);
    const common = { viewBox, width, height, filter: drawing.filter };
    const path = {
        // 캡슐이 나오는 곳에서 바닥까지, 바닥에서 한 번 튀는 높이, 굴러가는 길이 — 모두 px
        "--gacha-dx": `${travel.x * scale}px`,
        "--gacha-dy": `${travel.y * scale}px`,
        "--gacha-roll": `${roll * scale}px`,
        "--gacha-hop": `${hop * scale}px`,
        transformOrigin: origin(exit),
    } as CSSProperties;

    const hintRadius = hitRadius * 0.82;

    return (
        <div
            ref={rootRef}
            className="relative select-none"
            style={{ width, height, WebkitTouchCallout: "none" }}
            data-run={run}
            data-locked={locked ? "yes" : "no"}
        >
            {/* 기계 몸통 — 손잡이가 한 칸 돌 때마다 살짝 기운다. 손잡이는 그 안에서 돈다 */}
            <div ref={bodyRef} className="lab505-body absolute inset-0" style={{ transformOrigin: origin(foot) }}>
                {layers.map((layer, index) =>
                    index === capsuleLayer ? null : index === handleLayer ? (
                        <div
                            key={index}
                            ref={handleRef}
                            className="lab505-handle absolute inset-0 will-change-transform"
                            style={{ transformOrigin: origin(pivot), opacity: locked ? 0.6 : 1 }}
                        >
                            <Layer strokes={layer.strokes} groupRef={handleGroupRef} {...common} />
                        </div>
                    ) : (
                        <Layer key={index} strokes={layer.strokes} {...common} />
                    ),
                )}
            </div>

            {/* 크레딧 — 오른쪽 위에서 날아와 손잡이 틈으로 들어간다 */}
            {coinFly > 0 && (
                <div
                    key={coinFly}
                    className="lab505-coin absolute"
                    data-fly="on"
                    style={{
                        left: dial.x - handleRadius * 0.5,
                        top: dial.y - handleRadius * 0.5,
                        width: handleRadius,
                        height: handleRadius,
                    }}
                    aria-hidden="true"
                >
                    <svg width={handleRadius} height={handleRadius} viewBox="-10 -10 20 20">
                        <g filter={`url(#${drawing.filter})`}>
                            <circle r="8.4" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="2.4" />
                            <circle r="4.4" fill="none" stroke="var(--color-ink)" strokeWidth="1.3" />
                        </g>
                    </svg>
                </div>
            )}

            {/* 캡슐 — 나오는 곳에서 솟아 바닥에 닿고 한 번 튀어 굴러간다 */}
            <div className="lab505-capsule absolute inset-0 will-change-transform" style={path}>
                <Layer strokes={capsule.strokes} transform={capsule.transform} {...common} />
            </div>

            {/* 돌리는 방향 안내 — 손잡이를 한 번 잡으면 사라진다 */}
            {!touched && !locked && run === "off" && (
                <svg
                    className="lab505-hint pointer-events-none absolute text-ink"
                    style={{ left: dial.x - hitRadius, top: dial.y - hitRadius }}
                    width={hitRadius * 2}
                    height={hitRadius * 2}
                    viewBox={`0 0 ${hitRadius * 2} ${hitRadius * 2}`}
                    aria-hidden="true"
                >
                    <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.7">
                        <path
                            d={`M ${hitRadius} ${hitRadius - hintRadius} A ${hintRadius} ${hintRadius} 0 1 1 ${hitRadius - hintRadius} ${hitRadius}`}
                        />
                    </g>
                    <path
                        d={`M ${hitRadius - hintRadius} ${hitRadius} l -6 9 M ${hitRadius - hintRadius} ${hitRadius} l 6 9`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        opacity="0.7"
                    />
                </svg>
            )}

            {/* 손잡이를 잡는 자리 — 손가락이 이 안에서 시작해 어디로 돌려도 된다 */}
            <div
                role="slider"
                tabIndex={0}
                aria-label="가챠 손잡이. 손가락으로 원을 그리며 돌려요. 돌리기 어려우면 방향키나 Enter 로 한 칸씩 돌리거나, 아래의 '그냥 열기'를 눌러요."
                aria-orientation="horizontal"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={done}
                aria-valuetext={`${done}번째 딸깍, 모두 ${total}번`}
                aria-disabled={locked}
                className="absolute cursor-grab rounded-full focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-ink"
                style={{
                    left: dial.x - hitRadius,
                    top: dial.y - hitRadius,
                    width: hitRadius * 2,
                    height: hitRadius * 2,
                    touchAction: "none",
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                onKeyDown={onKeyDown}
                onContextMenu={(event) => event.preventDefault()}
            />

            {/* 소리말 */}
            {words.map((word) => (
                <span
                    key={word.id}
                    className="lab505-word pointer-events-none absolute whitespace-nowrap font-display text-base text-ink"
                    style={{ left: word.x, top: word.y }}
                    aria-hidden="true"
                >
                    {word.text}
                </span>
            ))}
        </div>
    );
});
