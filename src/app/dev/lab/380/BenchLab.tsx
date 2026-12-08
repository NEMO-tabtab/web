"use client";

import { useRef, useState } from "react";

import { Button, Card, PageHeader, PageShell, Section, Text } from "@/components/common";
import { LassoSurface } from "@/components/cutout/LassoSurface";
import { FIRST_DOWNLOAD_BYTES } from "@/lib/cutout/engine";
import { isUsableLasso, lassoMask, type Point } from "@/lib/cutout/lasso";
import type { Mask } from "@/lib/cutout/mask";
import { SAM_DOWNLOAD_BYTES, clearSamDownloads, hasSamDownloads, prepareSam } from "@/lib/cutout/mobileSam";
import { loadToCanvas, maskToPng, readRgba } from "@/lib/cutout/render";

import { BENCH_TAGS, OTHER_CATEGORY, parseManifest, type BenchTag } from "./manifest";
import { boundaryF, iou } from "./metrics";
import { averageByVariant, toMarkdown, type BenchRow } from "./summary";
import { TapPanel } from "./TapPanel";
import { overlayThumb, photoThumb, stickerThumb } from "./thumbs";
import { readTruthFile } from "./truth";
import { SAM_VARIANT, VARIANTS, runVariants } from "./variants";

/** 시험 사진 하나. 파일은 이 화면 안에서만 들고 있고 어디로도 보내지 않는다 */
interface LabItem {
    id: string;
    file: File;
    maskFile?: File;
    category: string;
    tags: BenchTag[];
    note?: string;
}

interface Tile {
    variant: string;
    label: string;
    overlay: string;
    sticker: string;
    iou?: number;
    boundaryF?: number;
    ms: number;
    failed: boolean;
}

interface ResultCard {
    item: LabItem;
    photo: string;
    truth?: string;
    tiles: Tile[];
}

interface Drawing {
    item: LabItem;
    source: HTMLCanvasElement;
    mask: Mask | null;
}

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(0);
const score = (value?: number) => (value === undefined ? "—" : (value * 100).toFixed(1));
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;

/**
 * 고른 파일을 설명 파일·사진·정답 모양으로 가른다. 폴더째 골랐으면 폴더 이름(images, masks)으로 가르고,
 * 파일만 골랐으면 폴더를 알 수 없으니 사진과 정답 모양 모두에서 이름으로 찾는다.
 */
function groupFiles(files: File[]) {
    const manifestFile = files.find((file) => file.name === "manifest.json");
    const images = new Map<string, File>();
    const masks = new Map<string, File>();
    for (const file of files) {
        if (file === manifestFile) continue;
        const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
        if (/(^|\/)masks\//.test(path)) masks.set(file.name, file);
        else if (/(^|\/)images\//.test(path)) images.set(file.name, file);
        else {
            images.set(file.name, file);
            masks.set(file.name, file);
        }
    }
    return { manifestFile, images, masks };
}

export default function BenchLab() {
    const [items, setItems] = useState<LabItem[]>([]);
    const [notice, setNotice] = useState<string[]>([]);
    const [running, setRunning] = useState(false);
    const [progress, setProgress] = useState("");
    const [cards, setCards] = useState<ResultCard[]>([]);
    const [rows, setRows] = useState<BenchRow[]>([]);
    const [view, setView] = useState<"overlay" | "sticker">("overlay");
    const [drawing, setDrawing] = useState<Drawing | null>(null);
    const [saved, setSaved] = useState<string | null>(null);
    /** MobileSAM 도 시험할지. 켜면 처음 한 번 모델을 받는다(약 45MB) */
    const [useSam, setUseSam] = useState(false);
    const [samNote, setSamNote] = useState("");
    const [tapping, setTapping] = useState<{ item: LabItem; source: HTMLCanvasElement } | null>(null);
    /** 이 화면에서 그린 정답 모양(사진 id → 마스크). 다시 시험하면 점수에 쓴다 */
    const drawn = useRef(new Map<string, Mask>());

    const pick = async (list: FileList | null) => {
        setCards([]);
        setRows([]);
        setDrawing(null);
        const { manifestFile, images, masks } = groupFiles(Array.from(list ?? []));

        if (!manifestFile) {
            // 설명 파일이 없으면 사진마다 한 줄씩. 종류를 알 수 없으니 '그 밖'으로 둔다
            const found: LabItem[] = [...images.values()]
                .filter((file) => file.type.startsWith("image/"))
                .map((file) => ({ id: file.name.replace(/\.[^.]+$/, ""), file, category: OTHER_CATEGORY, tags: [] }));
            setItems(found);
            setNotice(
                found.length
                    ? [
                          "설명 파일(manifest.json)이 없어서 사진마다 '그 밖'으로 시험해요. 정답 모양이 없으면 점수는 나오지 않아요.",
                      ]
                    : ["사진을 찾지 못했어요. manifest.json 과 사진을 함께 골라 주세요."],
            );
            return;
        }

        const parsed = parseManifest(await manifestFile.text());
        if (!parsed.ok) {
            setItems([]);
            setNotice([parsed.message]);
            return;
        }
        const missing: string[] = [];
        const next: LabItem[] = [];
        for (const entry of parsed.manifest.items) {
            const file = images.get(entry.image);
            if (!file) {
                missing.push(`${entry.id}: 사진 파일(${entry.image})이 없어요`);
                continue;
            }
            const maskFile = entry.mask ? masks.get(entry.mask) : undefined;
            if (entry.mask && !maskFile)
                missing.push(`${entry.id}: 정답 모양(${entry.mask})이 없어서 점수를 내지 않아요`);
            next.push({ id: entry.id, file, maskFile, category: entry.category, tags: entry.tags, note: entry.note });
        }
        setItems(next);
        setNotice(missing);
    };

    const start = async () => {
        setRunning(true);
        setCards([]);
        setRows([]);
        const nextRows: BenchRow[] = [];
        const variants = useSam ? [...VARIANTS, SAM_VARIANT] : VARIANTS;
        try {
            if (useSam) {
                setProgress("MobileSAM 모델을 준비하는 중…");
                await prepareSam((loaded, total) =>
                    setProgress(`MobileSAM 모델을 받는 중 ${Math.round((loaded / total) * 100)}%`),
                );
                setSamNote("");
            }
            for (const [index, item] of items.entries()) {
                setProgress(`${index + 1}/${items.length} · ${item.id} (처음이면 모델을 받느라 오래 걸려요)`);
                const source = await loadToCanvas(item.file);
                const rgba = readRgba(source);
                const truth =
                    drawn.current.get(item.id) ??
                    (item.maskFile ? await readTruthFile(item.maskFile, source.width, source.height) : null);
                const outcomes = await runVariants(source, rgba, { sam: useSam });

                // 물건을 하나도 못 찾아 누를 곳이 없었던 방법은 칸을 만들지 않는다
                const tiles: Tile[] = variants
                    .filter((variant) => outcomes[variant.id])
                    .map((variant) => {
                        const outcome = outcomes[variant.id];
                        const scored = truth && !outcome.failed;
                        const tile: Tile = {
                            variant: variant.label,
                            label: variant.label,
                            overlay: overlayThumb(source, outcome.mask),
                            sticker: stickerThumb(source, outcome.mask),
                            iou: scored ? iou(outcome.mask, truth) : undefined,
                            boundaryF: scored ? boundaryF(outcome.mask, truth) : undefined,
                            ms: outcome.ms,
                            failed: outcome.failed,
                        };
                        nextRows.push({
                            item: item.id,
                            category: item.category,
                            tags: item.tags,
                            variant: variant.label,
                            iou: tile.iou,
                            boundaryF: tile.boundaryF,
                            ms: outcome.ms,
                            coverage: outcome.coverage,
                            failed: outcome.failed,
                        });
                        return tile;
                    });
                setCards((prev) => [
                    ...prev,
                    { item, photo: photoThumb(source), truth: truth ? overlayThumb(source, truth) : undefined, tiles },
                ]);
                setRows([...nextRows]);
            }
            setProgress("끝났어요");
        } catch (error) {
            setProgress(`멈췄어요: ${error instanceof Error ? error.message : String(error)}`);
        } finally {
            setRunning(false);
        }
    };

    const openTap = async (item: LabItem) => {
        setDrawing(null);
        setTapping({ item, source: await loadToCanvas(item.file) });
    };

    const openDrawing = async (item: LabItem) => {
        setSaved(null);
        setTapping(null);
        const source = await loadToCanvas(item.file);
        setDrawing({ item, source, mask: drawn.current.get(item.id) ?? null });
    };

    const onLasso = (points: Point[]) => {
        setDrawing((current) => {
            if (!current || !isUsableLasso(points)) return current;
            const mask = lassoMask(points, current.source.width, current.source.height);
            drawn.current.set(current.item.id, mask);
            return { ...current, mask };
        });
    };

    const saveDrawing = async () => {
        if (!drawing?.mask) return;
        const blob = await maskToPng(drawing.mask);
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = `${drawing.item.id}.png`;
        link.click();
        URL.revokeObjectURL(url);
        setSaved(
            `${drawing.item.id}.png 을 내려받았어요. test-assets/cutout/masks/ 에 넣고 manifest.json 의 "mask" 에 파일 이름을 적어 주세요.`,
        );
    };

    const markdown = rows.length ? toMarkdown(rows) : "";
    const totals = averageByVariant(rows);

    return (
        <PageShell className="space-y-6">
            <PageHeader
                title="누끼 시험 (#380)"
                description="시험 사진으로 누끼를 따는 방법을 나란히 견줘요. 사진은 이 화면 안에서만 쓰고 어디로도 보내지 않아요."
            />

            <Section title="1. 시험 사진 고르기">
                <Card className="space-y-3">
                    <Text size="sm">
                        test-assets/cutout 의 <b>manifest.json</b>, <b>images</b> 의 사진, <b>masks</b> 의 정답 모양을
                        함께 골라요. 파일을 따로 골라도 되고 폴더째 골라도 돼요. 사진은 저장소에 올라가지 않아요.
                    </Text>
                    <div className="flex flex-wrap gap-2">
                        <label className="sticker-press cursor-pointer rounded-nemo bg-paper px-3 py-2 text-sm font-bold">
                            파일 고르기
                            <input
                                type="file"
                                multiple
                                accept="image/*,.json,application/json"
                                className="sr-only"
                                aria-label="시험 파일 고르기"
                                onChange={(event) => void pick(event.target.files)}
                            />
                        </label>
                        <label className="sticker-press cursor-pointer rounded-nemo bg-paper px-3 py-2 text-sm font-bold">
                            폴더 고르기
                            <input
                                type="file"
                                className="sr-only"
                                aria-label="시험 폴더 고르기"
                                ref={(element) => element?.setAttribute("webkitdirectory", "")}
                                onChange={(event) => void pick(event.target.files)}
                            />
                        </label>
                    </div>
                    <Text size="sm" tone="muted">
                        {items.length
                            ? `시험 사진 ${items.length}장 · 정답 모양 ${items.filter((item) => item.maskFile).length}장`
                            : "아직 고르지 않았어요."}
                    </Text>
                    {notice.map((line) => (
                        <Text key={line} size="xs" tone="muted" role="status">
                            {line}
                        </Text>
                    ))}
                </Card>
            </Section>

            <Section title="2. 시험">
                <Card className="space-y-3">
                    <Text size="sm">
                        방법 {VARIANTS.length}가지를 사진마다 돌려요. 처음에는 모델(약 {megabytes(FIRST_DOWNLOAD_BYTES)}
                        MB)을 받아요.
                    </Text>
                    <ul className="space-y-1 text-xs text-ink-soft">
                        {VARIANTS.map((variant) => (
                            <li key={variant.id}>
                                <b>{variant.label}</b> — {variant.description}
                            </li>
                        ))}
                    </ul>
                    <label className="flex items-start gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={useSam}
                            onChange={(event) => setUseSam(event.target.checked)}
                            className="mt-1"
                        />
                        <span>
                            <b>{SAM_VARIANT.label}</b>도 시험해요. {SAM_VARIANT.description} 처음 한 번 약{" "}
                            {megabytes(SAM_DOWNLOAD_BYTES)}MB를 받아요.
                        </span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                                void hasSamDownloads().then((has) =>
                                    setSamNote(
                                        has
                                            ? "MobileSAM 모델을 받아 둔 기기예요."
                                            : "MobileSAM 모델을 아직 받지 않았어요.",
                                    ),
                                )
                            }
                        >
                            받아 둔 모델 확인
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                                void clearSamDownloads().then(() => setSamNote("받아 둔 MobileSAM 모델을 지웠어요."))
                            }
                        >
                            받아 둔 MobileSAM 지우기
                        </Button>
                    </div>
                    {samNote && (
                        <Text size="xs" role="status">
                            {samNote}
                        </Text>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                        <Button onClick={() => void start()} disabled={running || items.length === 0}>
                            {running ? "시험하는 중…" : "시험 시작"}
                        </Button>
                        <Button variant="ghost" onClick={() => setView(view === "overlay" ? "sticker" : "overlay")}>
                            {view === "overlay" ? "스티커로 보기" : "겹쳐 보기"}
                        </Button>
                    </div>
                    {progress && (
                        <Text size="sm" role="status">
                            {progress}
                        </Text>
                    )}
                </Card>

                {cards.map((card) => (
                    <Card key={card.item.id} className="space-y-2" data-testid={`card-${card.item.id}`}>
                        <Text size="sm" weight="bold">
                            {card.item.id} · {card.item.category}
                            {card.item.tags.length > 0 &&
                                ` · ${card.item.tags.map((tag) => BENCH_TAGS[tag]).join(", ")}`}
                        </Text>
                        {card.item.note && (
                            <Text size="xs" tone="muted">
                                {card.item.note}
                            </Text>
                        )}
                        <div className="flex gap-2 overflow-x-auto pb-1">
                            <figure className="w-[150px] shrink-0">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={card.photo}
                                    alt={`${card.item.id} 원본`}
                                    className="w-full rounded-nemo border border-line"
                                />
                                <figcaption className="text-xs">원본</figcaption>
                            </figure>
                            {card.truth && (
                                <figure className="w-[150px] shrink-0">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={card.truth}
                                        alt={`${card.item.id} 정답`}
                                        className="w-full rounded-nemo border border-line"
                                    />
                                    <figcaption className="text-xs">정답</figcaption>
                                </figure>
                            )}
                            {card.tiles.map((tile) => (
                                <figure
                                    key={tile.variant}
                                    className="w-[150px] shrink-0"
                                    data-testid={`tile-${card.item.id}-${tile.variant}`}
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={view === "overlay" ? tile.overlay : tile.sticker}
                                        alt={`${card.item.id} ${tile.label}`}
                                        className="w-full rounded-nemo border border-line"
                                    />
                                    <figcaption className="text-xs">
                                        <b>{tile.label}</b>
                                        <br />
                                        {tile.failed
                                            ? "실패(너무 작거나 사진 전체)"
                                            : `IoU ${score(tile.iou)} · F ${score(tile.boundaryF)}`}
                                        <br />
                                        {seconds(tile.ms)}
                                    </figcaption>
                                </figure>
                            ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="ghost" onClick={() => void openDrawing(card.item)}>
                                정답 그리기
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => void openTap(card.item)}>
                                눌러서 오리기
                            </Button>
                        </div>
                    </Card>
                ))}
            </Section>

            <Section title="3. 점수">
                {totals.length === 0 ? (
                    <Text size="sm" tone="muted">
                        시험을 하면 방법별 평균이 나와요. 점수는 0~100이고 클수록 좋아요.
                    </Text>
                ) : (
                    <Card className="space-y-3">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm" data-testid="totals">
                                <thead>
                                    <tr>
                                        <th>방법</th>
                                        <th>사진</th>
                                        <th>점수 있는 사진</th>
                                        <th>IoU</th>
                                        <th>가장자리 F</th>
                                        <th>시간</th>
                                        <th>실패</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {totals.map((row) => (
                                        <tr key={row.variant}>
                                            <td>{row.variant}</td>
                                            <td>{row.count}</td>
                                            <td>{row.scored}</td>
                                            <td>{row.iou === null ? "—" : (row.iou * 100).toFixed(1)}</td>
                                            <td>{row.boundaryF === null ? "—" : (row.boundaryF * 100).toFixed(1)}</td>
                                            <td>{seconds(row.ms)}</td>
                                            <td>{row.failed}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <Button size="sm" onClick={() => void navigator.clipboard?.writeText(markdown)}>
                            표로 복사 (이슈에 붙여요)
                        </Button>
                        <textarea
                            readOnly
                            value={markdown}
                            aria-label="이슈에 붙일 표"
                            className="h-40 w-full rounded-nemo border border-line bg-cream p-2 font-mono text-xs"
                        />
                    </Card>
                )}
            </Section>

            {tapping && (
                <Section title={`눌러서 오리기 · ${tapping.item.id}`}>
                    <TapPanel
                        itemId={tapping.item.id}
                        source={tapping.source}
                        onUse={(mask) => drawn.current.set(tapping.item.id, mask)}
                        onClose={() => setTapping(null)}
                    />
                </Section>
            )}

            {drawing && (
                <Section title={`정답 그리기 · ${drawing.item.id}`}>
                    <Card className="space-y-3">
                        <Text size="sm">물건 둘레를 손가락이나 마우스로 한 바퀴 그려요. 그린 모양이 정답이 돼요.</Text>
                        <LassoSurface
                            source={drawing.source}
                            mask={drawing.mask}
                            onLasso={onLasso}
                            label="정답 그리기"
                        />
                        <div className="flex gap-2">
                            <Button onClick={() => void saveDrawing()} disabled={!drawing.mask}>
                                정답 저장(PNG 내려받기)
                            </Button>
                            <Button variant="ghost" onClick={() => setDrawing(null)}>
                                닫기
                            </Button>
                        </div>
                        {saved && (
                            <Text size="xs" role="status">
                                {saved}
                            </Text>
                        )}
                    </Card>
                </Section>
            )}
        </PageShell>
    );
}
