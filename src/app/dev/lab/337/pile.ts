import * as CANNON from "cannon-es";

/*
 * 키링 조각이 쏟아져 쌓이는 계산(#337). 화면과 떼어 둔 부분이라 테스트로 확인한다(pile.test.ts).
 * 미리 끝까지 계산해 장면마다 자리를 적어 두고, 화면은 그 기록을 부드럽게 이어 보여 준다 —
 * 계산이 느린 기기에서도 보여 주는 움직임은 끊기지 않는다.
 */

export interface PieceSpec {
    /** 조각을 감싸는 상자의 절반 크기(x, y, z). z가 두께다 */
    half: readonly [number, number, number];
}

/** 한 조각의 자리: x y z, 회전 x y z w, 나타났는가(0 또는 1) */
export const POSE_SIZE = 8;

/** 기록 한 장면은 몇 걸음마다 남기는가 */
export const STEPS_PER_FRAME = 2;
/** 계산 한 걸음의 시간(초) */
export const STEP_SECONDS = 1 / 60;
/** 조각이 쌓이는 그릇의 반지름 */
export const BOWL_RADIUS = 1.9;

const GRAVITY = -14;
/** 마지막 조각이 나온 뒤 가라앉기를 기다리는 가장 긴 걸음 수 */
const MAX_SETTLE_STEPS = 260;
const MAX_STEPS = 1500;

/** 씨앗이 같으면 같은 수를 내는 난수 */
export function seeded(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** 조각이 몇 걸음마다 하나씩 나올지 — 많을수록 빠르게 쏟아 전체 시간이 길어지지 않게 한다 */
export function spawnEvery(count: number): number {
    return Math.max(1, Math.min(6, Math.round(240 / Math.max(1, count))));
}

export interface PileSimulation {
    /** 한 걸음 나아간다 */
    step(): void;
    /** 지금 자리를 `out`(조각 수 × POSE_SIZE)에 쓴다 */
    pose(out: Float32Array): void;
    readonly stepCount: number;
    /** 다 나왔고 모두 가라앉았는가 */
    readonly done: boolean;
}

export function createPileSimulation(specs: readonly PieceSpec[], seed: number): PileSimulation {
    const random = seeded(seed);
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, GRAVITY, 0) });
    world.allowSleep = true;
    world.broadphase = new CANNON.SAPBroadphase(world);
    (world.solver as CANNON.GSSolver).iterations = 12;

    const plateMaterial = new CANNON.Material("plate");
    const floorMaterial = new CANNON.Material("floor");
    world.addContactMaterial(
        new CANNON.ContactMaterial(plateMaterial, plateMaterial, { friction: 0.5, restitution: 0.04 }),
    );
    world.addContactMaterial(
        new CANNON.ContactMaterial(plateMaterial, floorMaterial, { friction: 0.6, restitution: 0.03 }),
    );

    const floor = new CANNON.Body({ mass: 0, material: floorMaterial, shape: new CANNON.Plane() });
    floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(floor);

    // 그릇 벽 — 보이지 않는다. 조각이 멀리 흩어지지 않고 더미로 쌓이게 한다
    const wallCount = 24;
    for (let i = 0; i < wallCount; i++) {
        const angle = (i / wallCount) * Math.PI * 2;
        const width = (Math.PI * BOWL_RADIUS) / wallCount + 0.08;
        const wall = new CANNON.Body({
            mass: 0,
            material: floorMaterial,
            shape: new CANNON.Box(new CANNON.Vec3(0.12, 1.6, width)),
            position: new CANNON.Vec3(
                Math.cos(angle) * (BOWL_RADIUS + 0.12),
                1.6,
                Math.sin(angle) * (BOWL_RADIUS + 0.12),
            ),
        });
        wall.quaternion.setFromEuler(0, -angle, 0);
        world.addBody(wall);
    }

    const every = spawnEvery(specs.length);
    // 많을수록 넓게 떨어뜨려, 탑이 아니라 봉긋한 더미로 쌓이게 한다
    const spawnRadius = 0.3 + 0.6 * Math.sqrt(Math.min(1, specs.length / 150));
    const bodies: (CANNON.Body | null)[] = specs.map(() => null);
    let stepCount = 0;
    let done = specs.length === 0;

    const spawn = (index: number) => {
        const [hx, hy, hz] = specs[index].half;
        const angle = random() * Math.PI * 2;
        const radius = Math.sqrt(random()) * spawnRadius;
        const body = new CANNON.Body({
            mass: 1,
            material: plateMaterial,
            shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
            position: new CANNON.Vec3(Math.cos(angle) * radius, 2.3 + random() * 0.5, Math.sin(angle) * radius),
            linearDamping: 0.05,
            angularDamping: 0.25,
            allowSleep: true,
            sleepSpeedLimit: 0.12,
            sleepTimeLimit: 0.35,
        });
        body.quaternion.setFromEuler(random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2);
        body.velocity.set((random() - 0.5) * 0.6, -1.2, (random() - 0.5) * 0.6);
        body.angularVelocity.set((random() - 0.5) * 6, (random() - 0.5) * 6, (random() - 0.5) * 6);
        world.addBody(body);
        bodies[index] = body;
    };

    return {
        step() {
            if (done) return;
            if (stepCount % every === 0) {
                const next = stepCount / every;
                if (next < specs.length) spawn(next);
            }
            world.step(STEP_SECONDS);
            stepCount++;
            const lastSpawnStep = (specs.length - 1) * every;
            if (stepCount > lastSpawnStep) {
                const settled = bodies.every((body) => body !== null && body.sleepState === CANNON.Body.SLEEPING);
                if (settled || stepCount > lastSpawnStep + MAX_SETTLE_STEPS || stepCount >= MAX_STEPS) done = true;
            }
        },
        pose(out) {
            for (let i = 0; i < specs.length; i++) {
                const body = bodies[i];
                const at = i * POSE_SIZE;
                if (!body) {
                    out[at + 7] = 0;
                    continue;
                }
                out[at] = body.position.x;
                out[at + 1] = body.position.y;
                out[at + 2] = body.position.z;
                out[at + 3] = body.quaternion.x;
                out[at + 4] = body.quaternion.y;
                out[at + 5] = body.quaternion.z;
                out[at + 6] = body.quaternion.w;
                out[at + 7] = 1;
            }
        },
        get stepCount() {
            return stepCount;
        },
        get done() {
            return done;
        },
    };
}

export interface SimulateOptions {
    seed: number;
    /** 한 번에 이만큼(밀리초)까지만 계산하고 화면에 돌려준다 */
    budgetMs?: number;
    onProgress?: (ratio: number) => void;
    isCancelled?: () => boolean;
}

/** 끝까지 계산해 장면 기록을 돌려준다. 취소하면 null */
export async function simulatePile(
    specs: readonly PieceSpec[],
    options: SimulateOptions,
): Promise<Float32Array[] | null> {
    const { seed, budgetMs = 10, onProgress, isCancelled } = options;
    const simulation = createPileSimulation(specs, seed);
    const frames: Float32Array[] = [];
    const expected = Math.max(0, specs.length - 1) * spawnEvery(specs.length) + MAX_SETTLE_STEPS;

    const record = () => {
        const frame = new Float32Array(specs.length * POSE_SIZE);
        simulation.pose(frame);
        frames.push(frame);
    };
    record();
    while (!simulation.done) {
        const sliceStart = performance.now();
        while (!simulation.done && performance.now() - sliceStart < budgetMs) {
            simulation.step();
            if (simulation.stepCount % STEPS_PER_FRAME === 0) record();
        }
        onProgress?.(Math.min(1, simulation.stepCount / expected));
        if (isCancelled?.()) return null;
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    record();
    onProgress?.(1);
    return frames;
}
