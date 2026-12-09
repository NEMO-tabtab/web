"use client";

import { useState } from "react";

import { Card, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";
import { cn } from "@/lib/cn";

import {
    NAME_MODES,
    STATE_LABEL,
    ZOOMS,
    centroid,
    detailAt,
    findScene,
    isInView,
    nameVisible,
    shopState,
    SCENES,
    toStagePercent,
    STAGE,
    type NameMode,
    type SceneId,
    type Shop,
    type ShopState,
    type Zoom,
} from "./data";
import { MAP_TONES, MapArt, type MapTone } from "./MapArt";
import { PIN_KINDS, PinVisual, anchorOf, type PinKind } from "./Pins";

const CHECKS = [
    "캐릭터 핀이 이름만 적힌 핀보다 덜 복잡해 보이는지 — 특히 ‘붐빌 때’",
    "가 본 곳, 안 가 본 곳, 찜한 시리즈가 있는 곳이 핀의 모양과 표정만으로 구분되는지",
    "이름을 ‘눌렀을 때만’ 또는 ‘확대했을 때만’ 보이게 해도 가게를 찾을 수 있는지",
    "지도 색을 회색으로 낮추면 핀이 먼저 눈에 띄는지",
];

const VIEWS = [
    { id: "flip", label: "한 장씩 넘겨 보기" },
    { id: "stack", label: "네 가지 모아 보기" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

const STATES: readonly ShopState[] = ["visited", "unvisited", "wish", "visited-wish"];

function Group({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="space-y-1.5">
            <Text size="xs" tone="muted" weight="bold">
                {label}
            </Text>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
                {children}
            </div>
        </div>
    );
}

function MapStage({
    kind,
    shops,
    tone,
    zoom,
    nameMode,
    selectedId,
    onSelect,
}: {
    kind: PinKind;
    shops: readonly Shop[];
    tone: MapTone;
    zoom: Zoom;
    nameMode: NameMode;
    selectedId: string | null;
    onSelect: (id: string | null) => void;
}) {
    const focus = centroid(shops);
    const fx = (focus.x / STAGE.width) * 100;
    const fy = (focus.y / STAGE.height) * 100;
    const detail = detailAt(zoom);

    return (
        <div
            className="sticker relative aspect-[360/440] w-full overflow-hidden rounded-nemo bg-cream"
            onClick={() => onSelect(null)}
        >
            {/* 지도 그림 — 확대하면 focus 를 가운데에 두고 커진다. 핀은 커지지 않고 자리만 옮겨 간다 */}
            <div
                className="absolute inset-0"
                style={{
                    transformOrigin: `${fx}% ${fy}%`,
                    transform: `translate(${50 - fx}%, ${50 - fy}%) scale(${zoom})`,
                }}
            >
                <MapArt tone={tone} />
            </div>
            {shops.map((shop) => {
                const pos = toStagePercent(shop, focus, zoom);
                if (!isInView(pos)) return null;
                const selected = selectedId === shop.id;
                const nameOn = kind === "now" ? false : nameVisible(nameMode, zoom, selected);
                return (
                    <button
                        key={shop.id}
                        type="button"
                        aria-label={`${shop.name} — ${STATE_LABEL[shopState(shop)]}`}
                        aria-pressed={selected}
                        onClick={(event) => {
                            event.stopPropagation();
                            onSelect(selected ? null : shop.id);
                        }}
                        className="absolute block cursor-pointer appearance-none bg-transparent p-0"
                        style={{
                            left: `${pos.left}%`,
                            top: `${pos.top}%`,
                            transform: anchorOf(kind, detail),
                            zIndex: selected ? 60 : Math.round(pos.top),
                        }}
                    >
                        <PinVisual kind={kind} shop={shop} zoom={zoom} nameOn={nameOn} selected={selected} />
                    </button>
                );
            })}
        </div>
    );
}

/** 핀 상태 범례 — 같은 핀을 상태마다 하나씩 */
function Legend({ kind }: { kind: PinKind }) {
    if (kind === "now") {
        return (
            <Text size="xs" tone="muted">
                지금의 핀은 상태와 관계없이 모두 같아요. 이름만 달라요.
            </Text>
        );
    }
    return (
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            {STATES.map((state) => {
                const sample: Shop = {
                    id: `legend-${state}`,
                    name: "",
                    x: 0,
                    y: 0,
                    visited: state === "visited" || state === "visited-wish",
                    wish: state === "wish" || state === "visited-wish",
                };
                return (
                    <div key={state} className="flex items-center gap-2">
                        <div className="relative flex h-14 w-12 shrink-0 items-center justify-center">
                            <PinVisual
                                kind={kind === "lod" ? "face" : kind}
                                shop={sample}
                                zoom={3}
                                nameOn={false}
                                selected={false}
                            />
                        </div>
                        <Text size="xs" as="span">
                            {STATE_LABEL[state]}
                        </Text>
                    </div>
                );
            })}
        </div>
    );
}

export default function MapLab() {
    const [view, setView] = useState<ViewId>("flip");
    const [kind, setKind] = useState<PinKind>("now");
    const [tone, setTone] = useState<MapTone>("bw");
    const [sceneId, setSceneId] = useState<SceneId>("spread");
    const [zoom, setZoom] = useState<Zoom>(1);
    const [nameMode, setNameMode] = useState<NameMode>("tap");
    const [selectedId, setSelectedId] = useState<string | null>(null);

    const scene = findScene(sceneId);
    const selected = scene.shops.find((shop) => shop.id === selectedId) ?? null;
    const kindInfo = PIN_KINDS.find((item) => item.id === kind) ?? PIN_KINDS[0];
    const toneInfo = MAP_TONES.find((item) => item.id === tone) ?? MAP_TONES[0];

    const stage = (pinKind: PinKind) => (
        <MapStage
            kind={pinKind}
            shops={scene.shops}
            tone={tone}
            zoom={zoom}
            nameMode={nameMode}
            selectedId={selectedId}
            onSelect={setSelectedId}
        />
    );

    return (
        <PageShell className="space-y-8">
            <PageHeader
                title="시험: 캐릭터 지도 핀"
                description="지금의 글자 핀과 캐릭터 핀 세 가지를 같은 가짜 지도에서 견줘요. 앱 화면은 바뀌지 않아요."
                backHref="/dev/lab"
            />

            <Card padding="sm" className="space-y-2">
                <Text size="sm" weight="bold">
                    무엇을 보면 되나요?
                </Text>
                <ul className="list-disc space-y-1 pl-5">
                    {CHECKS.map((check) => (
                        <li key={check}>
                            <Text size="xs" tone="muted" as="span">
                                {check}
                            </Text>
                        </li>
                    ))}
                </ul>
                <Text size="xs" tone="muted">
                    지도는 그림이에요. 실제 지도와 모양이 달라서, 핀이 지도 위에서 어떻게 보이는지만 봐 주세요.
                </Text>
            </Card>

            <Section title="보는 방법" description="바꾸면 아래 지도에 바로 보여요. 핀을 눌러 보세요.">
                <Card padding="sm" className="space-y-3">
                    <Group label="보기">
                        {VIEWS.map((item) => (
                            <Chip key={item.id} selected={item.id === view} onClick={() => setView(item.id)}>
                                {item.label}
                            </Chip>
                        ))}
                    </Group>
                    {view === "flip" && (
                        <Group label="핀 모양">
                            {PIN_KINDS.map((item) => (
                                <Chip key={item.id} selected={item.id === kind} onClick={() => setKind(item.id)}>
                                    {item.label}
                                </Chip>
                            ))}
                        </Group>
                    )}
                    <Group label="지도 색">
                        {MAP_TONES.map((item) => (
                            <Chip key={item.id} selected={item.id === tone} onClick={() => setTone(item.id)}>
                                {item.label}
                            </Chip>
                        ))}
                    </Group>
                    <Group label="가게 배치">
                        {SCENES.map((item) => (
                            <Chip
                                key={item.id}
                                selected={item.id === sceneId}
                                onClick={() => {
                                    setSceneId(item.id);
                                    setSelectedId(null);
                                }}
                            >
                                {item.label}
                            </Chip>
                        ))}
                    </Group>
                    <Group label="확대">
                        {ZOOMS.map((item) => (
                            <Chip key={item.id} selected={item.id === zoom} onClick={() => setZoom(item.id)}>
                                {item.label}
                            </Chip>
                        ))}
                    </Group>
                    <Group label="이름 보이기 (캐릭터 핀)">
                        {NAME_MODES.map((item) => (
                            <Chip key={item.id} selected={item.id === nameMode} onClick={() => setNameMode(item.id)}>
                                {item.label}
                            </Chip>
                        ))}
                    </Group>
                    <Text size="xs" tone="muted">
                        {scene.note} {toneInfo.note}
                    </Text>
                </Card>
            </Section>

            <Section title="지도">
                {view === "flip" ? (
                    <div className="space-y-3">
                        <Text size="xs" tone="muted">
                            {kindInfo.note}
                        </Text>
                        {stage(kind)}
                        <Legend kind={kind} />
                    </div>
                ) : (
                    <div className="grid gap-6 lg:grid-cols-2">
                        {PIN_KINDS.map((item) => (
                            <div key={item.id} className="space-y-1.5">
                                <Text size="sm" weight="bold">
                                    {item.label}
                                </Text>
                                {stage(item.id)}
                            </div>
                        ))}
                    </div>
                )}
                <Card padding="sm" className={cn("space-y-0.5", !selected && "text-ink-soft")}>
                    {selected ? (
                        <>
                            <Text size="sm" weight="bold">
                                {selected.name}
                            </Text>
                            <Text size="xs" tone="muted">
                                {STATE_LABEL[shopState(selected)]}
                            </Text>
                        </>
                    ) : (
                        <Text size="xs" tone="muted">
                            핀을 누르면 여기에 가게 정보가 보여요. 지도의 빈 곳을 누르면 선택이 풀려요.
                        </Text>
                    )}
                </Card>
            </Section>
        </PageShell>
    );
}
