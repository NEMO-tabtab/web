import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ART_SIZE, DESIGN_COUNT, loadDesign } from "./art";
import { createFrameLoop } from "./frameLoop";
import { buildKeyring, createTexture, type KeyringGeometry } from "./keyring";
import { POSE_SIZE, STEPS_PER_FRAME, STEP_SECONDS, simulatePile } from "./pile";
import { stackPile } from "./stack";
import { TIERS, type Quality, type Tier } from "./tiers";
import { traceOutline } from "./trace";

/*
 * 키링 더미를 그리고 돌려 보게 하는 장면(#337). 화면 틀(React)과 떼어 두어, 열릴 때 한 번만 만들고 조건이 바뀌면 더미만 다시 쌓는다.
 * 같은 모양의 조각은 한 번에 묶어 그린다(InstancedMesh) — 150개여도 그리기 횟수가 모양 수만큼만 든다.
 */

export type PilePhase = "preparing" | "computing" | "playing" | "ready" | "error";

export type { Quality };

export interface PileStats {
    phase: PilePhase;
    /** 계산 진행(0~1) */
    progress: number;
    /** 쌓이는 모습을 미리 계산하는 데 걸린 시간(ms) */
    computeMs: number | null;
    /** 돌리는 동안의 초당 그림 수 */
    fps: number | null;
    triangles: number;
    calls: number;
    pieces: number;
    /** 지금 쓰는 해상도 배율. 그림이 느리면 자동으로 내려간다 */
    pixelRatio: number;
    /** 한 장을 그리라고 시키는 데 걸린 시간(ms, 자바스크립트 쪽). 이게 짧은데 초당 그림 수가 낮으면 그래픽 칩 쪽이 느린 것이다 */
    cpuMs: number | null;
    message?: string;
}

export interface PileOptions {
    count: number;
    /** 서로 다른 모양의 수 */
    designs: number;
    /** 다시 쏟을 때마다 바뀌는 번호 — 쏟아지는 모습이 달라진다 */
    runId: number;
}

interface Design {
    geometry: KeyringGeometry;
    face: THREE.Material;
    texture: THREE.CanvasTexture;
}

const FPS_WINDOW = 30;
/** 이 시간(ms)보다 느리게 그려지면 해상도를 한 단계 낮춘다 — 약 40장/초 */
const SLOW_FRAME_MS = 25;
const RATIO_STEP = 0.25;

/** 번쩍이는 재질을 빛 계산 없이 내는 그림(매트캡) — 공 하나를 그린 것으로, 면이 향한 방향에 따라 밝기가 정해진다 */
function createMatcap(
    disposables: { dispose(): void }[],
    stops: readonly (readonly [number, string])[],
): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (context) {
        const gradient = context.createRadialGradient(size * 0.36, size * 0.3, 0, size / 2, size / 2, size * 0.62);
        for (const [offset, color] of stops) gradient.addColorStop(offset, color);
        context.fillStyle = gradient;
        context.fillRect(0, 0, size, size);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    disposables.push(texture);
    return texture;
}

export class PileEngine {
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    private readonly controls: OrbitControls;
    private readonly pileGroup = new THREE.Group();
    private readonly edgeMaterial: THREE.Material;
    private readonly ringMaterial: THREE.Material;
    private readonly designs = new Map<number, Promise<Design>>();
    private readonly resizeObserver: ResizeObserver;
    private readonly disposables: { dispose(): void }[] = [];
    private readonly reducedMotion: boolean;
    private readonly tier: Tier;

    private pixelRatio: number;
    /** 이어서 느리게 그려진 장면 수 */
    private slowFrames = 0;
    private token = 0;
    /** 한 번 갱신에 한 번만 그린다(#342) */
    private readonly loop = createFrameLoop((now) => this.tick(now));
    private lastTime = 0;
    private frameTimes: number[] = [];
    private cpuTimes: number[] = [];
    private lastEmit = 0;
    private stats: PileStats;

    private instances: { plate: THREE.InstancedMesh; ring: THREE.InstancedMesh | null }[] = [];
    private usedDesigns = 1;
    private frames: Float32Array[] = [];
    private playhead = 0;
    private playing = false;
    private speed = 1;

    private readonly matrix = new THREE.Matrix4();
    private readonly position = new THREE.Vector3();
    private readonly quaternionA = new THREE.Quaternion();
    private readonly quaternionB = new THREE.Quaternion();
    private readonly scale = new THREE.Vector3();

    constructor(
        private readonly container: HTMLElement,
        readonly quality: Quality,
        private readonly onStats: (stats: PileStats) => void,
    ) {
        this.tier = TIERS[quality];
        this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        this.renderer = new THREE.WebGLRenderer({
            antialias: this.tier.antialias,
            alpha: true,
            powerPreference: this.tier.physics ? "high-performance" : "default",
        });
        this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.tier.maxPixelRatio);
        this.renderer.setPixelRatio(this.pixelRatio);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.toneMapping = THREE.NoToneMapping;
        this.stats = {
            phase: "preparing",
            progress: 0,
            computeMs: null,
            fps: null,
            triangles: 0,
            calls: 0,
            pieces: 0,
            pixelRatio: this.pixelRatio,
            cpuMs: null,
        };
        const canvas = this.renderer.domElement;
        canvas.style.display = "block";
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        container.appendChild(canvas);

        if (this.tier.environment) {
            // 반짝이는 아크릴의 비침은 방 하나의 빛(환경 지도)으로 낸다 — 그림자 지도보다 가볍다
            const pmrem = new THREE.PMREMGenerator(this.renderer);
            const room = new RoomEnvironment();
            this.scene.environment = pmrem.fromScene(room, 0.04).texture;
            room.dispose();
            pmrem.dispose();

            const sun = new THREE.DirectionalLight(0xffffff, 1.1);
            sun.position.set(2.5, 5, 3);
            this.scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xe9e3d6, 0.35));

            this.edgeMaterial = new THREE.MeshStandardMaterial({
                color: 0xeaf2ff,
                roughness: 0.08,
                metalness: 0,
                envMapIntensity: 1.5,
            });
            this.ringMaterial = new THREE.MeshStandardMaterial({
                color: 0xd9dde3,
                roughness: 0.28,
                metalness: 0.95,
                envMapIntensity: 1.2,
            });
        } else {
            // 가볍게: 환경 지도 없이 빛 두 개만 쓰고, 번쩍임은 그림 한 장(매트캡)으로 낸다
            const sun = new THREE.DirectionalLight(0xffffff, 1.5);
            sun.position.set(2.5, 5, 3);
            this.scene.add(sun, new THREE.AmbientLight(0xffffff, 1.9));
            const acrylic = createMatcap(this.disposables, [
                [0, "#ffffff"],
                [0.55, "#e4eefb"],
                [1, "#a9bad0"],
            ]);
            const metal = createMatcap(this.disposables, [
                [0, "#ffffff"],
                [0.35, "#cfd3d9"],
                [0.75, "#8b929c"],
                [1, "#5c626b"],
            ]);
            this.edgeMaterial = new THREE.MeshMatcapMaterial({ matcap: acrylic });
            this.ringMaterial = new THREE.MeshMatcapMaterial({ matcap: metal });
        }
        this.disposables.push(this.edgeMaterial, this.ringMaterial);

        this.addBase();
        this.scene.add(this.pileGroup);

        this.camera.position.set(3.2, 2.8, 3.8);
        this.controls = new OrbitControls(this.camera, canvas);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.07;
        this.controls.rotateSpeed = 0.85;
        this.controls.zoomSpeed = 0.8;
        this.controls.enablePan = false;
        this.controls.maxPolarAngle = Math.PI * 0.485;
        this.controls.autoRotateSpeed = 1.6;
        this.controls.addEventListener("change", this.invalidate);
        this.controls.addEventListener("start", this.invalidate);

        this.resizeObserver = new ResizeObserver(() => {
            this.resize();
            this.invalidate();
        });
        this.resizeObserver.observe(container);
        this.resize();
    }

    /** 받침과 바닥에 드리운 옅은 그림자 */
    private addBase() {
        const base = new THREE.Mesh(
            new THREE.CylinderGeometry(2.55, 2.65, 0.08, this.tier.physics ? 72 : 40),
            this.tier.physics
                ? new THREE.MeshStandardMaterial({ color: 0xe9e3d6, roughness: 0.92 })
                : new THREE.MeshLambertMaterial({ color: 0xe9e3d6 }),
        );
        base.position.y = -0.04;
        this.scene.add(base);
        this.disposables.push(base.geometry, base.material as THREE.Material);

        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (context) {
            const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
            gradient.addColorStop(0, "rgba(40,30,20,0.24)");
            gradient.addColorStop(0.55, "rgba(40,30,20,0.09)");
            gradient.addColorStop(1, "rgba(40,30,20,0)");
            context.fillStyle = gradient;
            context.fillRect(0, 0, size, size);
        }
        const texture = new THREE.CanvasTexture(canvas);
        const shadow = new THREE.Mesh(
            new THREE.PlaneGeometry(4.4, 4.4),
            new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.003;
        this.scene.add(shadow);
        this.disposables.push(texture, shadow.geometry, shadow.material as THREE.Material);
    }

    private resize() {
        const { clientWidth: width, clientHeight: height } = this.container;
        if (width === 0 || height === 0) return;
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    }

    private emit(patch: Partial<PileStats>, force = true) {
        this.stats = { ...this.stats, ...patch };
        const now = performance.now();
        if (force || now - this.lastEmit > 400) {
            this.lastEmit = now;
            this.onStats(this.stats);
        }
    }

    private design(index: number): Promise<Design> {
        let found = this.designs.get(index);
        if (!found) {
            found = loadDesign(index).then((art) => {
                const outline = traceOutline(art.mask, ART_SIZE, ART_SIZE, this.tier.trace);
                if (!outline) throw new Error("그림에서 윤곽을 찾지 못했어요");
                const geometry = buildKeyring(outline, this.tier.detail);
                const texture = createTexture(
                    art.canvas,
                    this.tier.physics ? this.renderer.capabilities.getMaxAnisotropy() : 1,
                );
                const face = this.tier.physics
                    ? new THREE.MeshStandardMaterial({
                          map: texture,
                          roughness: 0.5,
                          metalness: 0,
                          envMapIntensity: 0.45,
                      })
                    : new THREE.MeshLambertMaterial({ map: texture });
                this.disposables.push(geometry.plate, texture, face);
                if (geometry.ring) this.disposables.push(geometry.ring);
                return { geometry, face, texture };
            });
            this.designs.set(index, found);
        }
        return found;
    }

    private clearPile() {
        this.playing = false;
        for (const { plate, ring } of this.instances) {
            this.pileGroup.remove(plate);
            plate.dispose();
            if (ring) {
                this.pileGroup.remove(ring);
                ring.dispose();
            }
        }
        this.instances = [];
        this.frames = [];
    }

    /** 더미를 새로 쌓는다. 앞서 하던 계산은 버린다 */
    async setPile({ count, designs, runId }: PileOptions) {
        const token = ++this.token;
        this.clearPile();
        this.frameTimes = [];
        this.cpuTimes = [];
        this.slowFrames = 0;
        this.emit({
            phase: "preparing",
            progress: 0,
            computeMs: null,
            pieces: count,
            triangles: 0,
            calls: 0,
            message: undefined,
        });
        this.invalidate();
        try {
            const used = Math.max(1, Math.min(designs, DESIGN_COUNT));
            const ready: Design[] = [];
            for (let d = 0; d < used; d++) {
                ready.push(await this.design(d));
                if (token !== this.token) return;
            }
            this.usedDesigns = used;
            const specs = Array.from({ length: count }, (_, i) => ({ half: ready[i % used].geometry.half }));

            this.emit({ phase: "computing", progress: 0 });
            const startedAt = performance.now();
            const seed = runId * 7919 + count;
            const frames = this.tier.physics
                ? await simulatePile(specs, {
                      seed,
                      onProgress: (progress) => this.emit({ progress }, false),
                      isCancelled: () => token !== this.token,
                  })
                : stackPile(specs, seed);
            if (!frames || token !== this.token) return;
            const computeMs = Math.round(performance.now() - startedAt);

            this.buildInstances(ready, count, used);
            this.frames = frames;
            this.fitCamera(frames[frames.length - 1], count);
            this.speed = count > 80 ? 1.3 : 1;
            this.playhead = this.reducedMotion ? frames.length - 1 : 0;
            this.playing = !this.reducedMotion;
            this.applyPose(this.playhead);
            this.emit({ phase: this.playing ? "playing" : "ready", progress: 1, computeMs });
            this.invalidate();
        } catch (error) {
            if (token !== this.token) return;
            this.emit({ phase: "error", message: error instanceof Error ? error.message : "알 수 없는 오류" });
        }
    }

    private buildInstances(ready: Design[], count: number, used: number) {
        for (let d = 0; d < used; d++) {
            const pieces = Math.ceil((count - d) / used);
            if (pieces <= 0) continue;
            const { geometry, face } = ready[d];
            const plate = new THREE.InstancedMesh(geometry.plate, [face, this.edgeMaterial], pieces);
            plate.frustumCulled = false;
            this.pileGroup.add(plate);
            let ring: THREE.InstancedMesh | null = null;
            if (geometry.ring) {
                ring = new THREE.InstancedMesh(geometry.ring, this.ringMaterial, pieces);
                ring.frustumCulled = false;
                this.pileGroup.add(ring);
            }
            this.instances.push({ plate, ring });
        }
    }

    /** 다 쌓인 모습에 맞춰 카메라가 볼 자리와 거리를 정한다 */
    private fitCamera(finalPose: Float32Array, count: number) {
        let maxY = 0.1;
        let centerX = 0;
        let centerZ = 0;
        for (let i = 0; i < count; i++) {
            centerX += finalPose[i * POSE_SIZE] / count;
            centerZ += finalPose[i * POSE_SIZE + 2] / count;
        }
        // 더미의 가운데를 보고, 가장 먼 조각까지 화면에 들어오게 한다
        let maxR = 0.3;
        for (let i = 0; i < count; i++) {
            const at = i * POSE_SIZE;
            maxY = Math.max(maxY, finalPose[at + 1]);
            maxR = Math.max(maxR, Math.hypot(finalPose[at] - centerX, finalPose[at + 2] - centerZ));
        }
        const targetY = Math.min(1.1, Math.max(0.04, maxY * 0.45));
        const radius = Math.hypot(maxR + 0.25, maxY * 0.5 + 0.2);
        // 세로로 긴 틀에서는 가로 시야가 더 좁다 — 좁은 쪽에 맞춰 거리를 정한다
        const vertical = THREE.MathUtils.degToRad(this.camera.fov / 2);
        const horizontal = Math.atan(Math.tan(vertical) * this.camera.aspect);
        const distance = (radius / Math.sin(Math.min(vertical, horizontal))) * 0.95;
        const direction = new THREE.Vector3(0.5, 0.78, 0.7).normalize();
        this.controls.target.set(centerX, targetY, centerZ);
        this.camera.position.copy(direction.multiplyScalar(distance)).add(this.controls.target);
        this.controls.minDistance = distance * 0.35;
        this.controls.maxDistance = distance * 2.2;
        this.controls.update();
    }

    /** `playhead`(장면 번호, 소수 가능)의 자리를 모든 조각에 적용한다 */
    private applyPose(playhead: number) {
        const frames = this.frames;
        if (frames.length === 0) return;
        const index = Math.min(frames.length - 1, Math.floor(playhead));
        const next = Math.min(frames.length - 1, index + 1);
        const mix = Math.min(1, playhead - index);
        const a = frames[index];
        const b = frames[next];
        const count = a.length / POSE_SIZE;
        const used = this.usedDesigns;
        for (let i = 0; i < count; i++) {
            const at = i * POSE_SIZE;
            const group = this.instances[i % used];
            if (!group) continue;
            const slot = Math.floor(i / used);
            if (b[at + 7] === 0) {
                this.matrix.makeScale(0, 0, 0);
            } else {
                const from = a[at + 7] === 0 ? b : a;
                this.position.set(
                    from[at] + (b[at] - from[at]) * mix,
                    from[at + 1] + (b[at + 1] - from[at + 1]) * mix,
                    from[at + 2] + (b[at + 2] - from[at + 2]) * mix,
                );
                this.quaternionA.set(from[at + 3], from[at + 4], from[at + 5], from[at + 6]);
                this.quaternionB.set(b[at + 3], b[at + 4], b[at + 5], b[at + 6]);
                this.quaternionA.slerp(this.quaternionB, mix);
                this.scale.set(1, 1, 1);
                this.matrix.compose(this.position, this.quaternionA, this.scale);
            }
            group.plate.setMatrixAt(slot, this.matrix);
            group.ring?.setMatrixAt(slot, this.matrix);
        }
        for (const { plate, ring } of this.instances) {
            plate.instanceMatrix.needsUpdate = true;
            if (ring) ring.instanceMatrix.needsUpdate = true;
        }
    }

    setAutoRotate(on: boolean) {
        this.controls.autoRotate = on && !this.reducedMotion;
        this.invalidate();
    }

    private invalidate = () => this.loop.invalidate();

    /** 느리게 그려지는 기기에서 해상도를 한 단계씩 낮춘다. 한 번 낮추면 이 화면을 닫을 때까지 유지한다 */
    private adaptResolution(average: number) {
        if (average * 1000 <= SLOW_FRAME_MS) {
            this.slowFrames = 0;
            return;
        }
        // 한두 장 느린 것은 넘기고, 이어서 느릴 때만 낮춘다
        if (++this.slowFrames < 12) return;
        this.slowFrames = 0;
        const next = Math.max(this.tier.minPixelRatio, this.pixelRatio - RATIO_STEP);
        if (next >= this.pixelRatio) return;
        this.pixelRatio = next;
        this.renderer.setPixelRatio(next);
        this.resize();
        this.frameTimes = [];
        this.emit({ pixelRatio: next });
    }

    /** 한 번 갱신에서 그린다. 움직임이 남아 있어 이어서 그려야 하면 true */
    private tick(now: number): boolean {
        const startedAt = performance.now();
        const dt = this.lastTime ? Math.min(0.05, (now - this.lastTime) / 1000) : 1 / 60;
        this.lastTime = now;
        let again = false;

        if (this.playing) {
            this.playhead += (dt / (STEPS_PER_FRAME * STEP_SECONDS)) * this.speed;
            if (this.playhead >= this.frames.length - 1) {
                this.playhead = this.frames.length - 1;
                this.playing = false;
                this.emit({ phase: "ready" });
            }
            this.applyPose(this.playhead);
            again = true;
        }
        if (this.controls.update(dt)) again = true;
        if (this.controls.autoRotate) again = true;

        this.renderer.render(this.scene, this.camera);
        const cpu = performance.now() - startedAt;

        if (again) {
            this.cpuTimes.push(cpu);
            if (this.cpuTimes.length > FPS_WINDOW) this.cpuTimes.shift();
            const cpuAverage = this.cpuTimes.reduce((sum, t) => sum + t, 0) / this.cpuTimes.length;
            this.frameTimes.push(dt);
            if (this.frameTimes.length > FPS_WINDOW) this.frameTimes.shift();
            const average = this.frameTimes.reduce((sum, t) => sum + t, 0) / this.frameTimes.length;
            if (this.frameTimes.length >= 12) this.adaptResolution(average);
            const info = this.renderer.info.render;
            this.emit(
                {
                    fps: Math.round(1 / average),
                    cpuMs: Math.round(cpuAverage * 10) / 10,
                    triangles: info.triangles,
                    calls: info.calls,
                },
                false,
            );
            return true;
        }
        // 멈추면 다음에 다시 움직일 때 첫 시간 차이가 크지 않게 한다
        this.lastTime = 0;
        const info = this.renderer.info.render;
        this.emit({ triangles: info.triangles, calls: info.calls });
        return false;
    }

    dispose() {
        this.token++;
        this.loop.cancel();
        this.resizeObserver.disconnect();
        this.controls.dispose();
        this.clearPile();
        for (const item of this.disposables) item.dispose();
        this.scene.environment?.dispose();
        this.renderer.dispose();
        this.renderer.domElement.remove();
    }
}
