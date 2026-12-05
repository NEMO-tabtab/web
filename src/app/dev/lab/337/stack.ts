import * as THREE from "three";

import { BOWL_RADIUS, POSE_SIZE, STEPS_PER_FRAME, STEP_SECONDS, seeded, spawnEvery, type PieceSpec } from "./pile";

/*
 * 가벼운 쌓기 계산(#337). 물리 엔진 없이, 조각을 하나씩 "높이 지도" 위에 내려놓는다.
 * 조각은 이미 쌓인 더미의 높이를 읽어 그 위에 눕고, 너무 가파른 곳에서는 비탈 아래로 미끄러진다.
 * 계산은 조각 수에 비례해 밀리초 안에 끝난다(물리 계산은 150개에 2초 넘게 걸렸다).
 * 떨어지는 모습은 자유 낙하 식으로 그려 같은 모양의 장면 기록을 돌려준다 — 화면은 두 방식을 구별하지 않는다.
 */

/** 높이 지도 한 칸의 크기 */
const CELL = 0.05;
const GRID = Math.ceil((BOWL_RADIUS * 2 + 0.3) / CELL);
const ORIGIN = -(GRID * CELL) / 2;
/** 쌓인 더미의 비탈이 이보다 가파르면 조각이 미끄러진다(높이/거리) */
const REPOSE = 0.55;
const GRAVITY = 14;
const SPAWN_HEIGHT = 3.2;
const SAMPLES = 5;

export interface FinalPose {
    position: THREE.Vector3;
    quaternion: THREE.Quaternion;
    /** 떨어지기 시작하는 높이와 가로 자리 */
    spawn: THREE.Vector3;
    spawnQuaternion: THREE.Quaternion;
    /** 떨어지는 데 걸리는 시간(초) */
    fall: number;
}

class HeightMap {
    readonly data = new Float32Array(GRID * GRID);

    private index(x: number, z: number): number {
        const ix = Math.min(GRID - 1, Math.max(0, Math.floor((x - ORIGIN) / CELL)));
        const iz = Math.min(GRID - 1, Math.max(0, Math.floor((z - ORIGIN) / CELL)));
        return iz * GRID + ix;
    }

    at(x: number, z: number): number {
        return this.data[this.index(x, z)];
    }

    raise(x: number, z: number, height: number) {
        const i = this.index(x, z);
        if (height > this.data[i]) this.data[i] = height;
    }
}

interface Fit {
    /** 비탈의 기울기(x, z 방향) */
    a: number;
    b: number;
    /** 가운데 자리에서 조각 밑면이 놓이는 높이 */
    c: number;
}

/** 조각 밑에 있는 높이들을 읽어, 그 위를 모두 덮는 가장 낮은 평면을 찾는다 */
function fitPlane(map: HeightMap, x: number, z: number, yaw: number, hx: number, hy: number): Fit {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const points: { dx: number; dz: number; h: number }[] = [];
    for (let i = 0; i < SAMPLES; i++) {
        for (let j = 0; j < SAMPLES; j++) {
            const u = (i / (SAMPLES - 1) - 0.5) * 2 * 0.8 * hx;
            const v = (j / (SAMPLES - 1) - 0.5) * 2 * 0.8 * hy;
            const dx = u * cos - v * sin;
            const dz = u * sin + v * cos;
            points.push({ dx, dz, h: map.at(x + dx, z + dz) });
        }
    }
    let sxx = 0;
    let sxz = 0;
    let szz = 0;
    let sxh = 0;
    let szh = 0;
    let mean = 0;
    for (const p of points) mean += p.h / points.length;
    for (const p of points) {
        sxx += p.dx * p.dx;
        sxz += p.dx * p.dz;
        szz += p.dz * p.dz;
        sxh += p.dx * (p.h - mean);
        szh += p.dz * (p.h - mean);
    }
    const det = sxx * szz - sxz * sxz;
    let a = 0;
    let b = 0;
    if (Math.abs(det) > 1e-9) {
        a = (sxh * szz - szh * sxz) / det;
        b = (szh * sxx - sxh * sxz) / det;
    }
    // 가파른 비탈을 그대로 따라 눕지 않는다 — 너무 기울면 비탈 아래로 미끄러지는 쪽에서 처리한다
    const limit = 1.4;
    a = Math.max(-limit, Math.min(limit, a));
    b = Math.max(-limit, Math.min(limit, b));
    let c = -Infinity;
    for (const p of points) c = Math.max(c, p.h - a * p.dx - b * p.dz);
    return { a, b, c };
}

const UP = new THREE.Vector3(0, 1, 0);

function randomQuaternion(random: () => number): THREE.Quaternion {
    return new THREE.Quaternion().setFromEuler(
        new THREE.Euler(random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2),
    );
}

/** 조각 하나를 더미 위에 내려놓고, 높이 지도를 갱신한다 */
function place(spec: PieceSpec, random: () => number, map: HeightMap, count: number): FinalPose {
    const [hx, hy, hz] = spec.half;
    // 가운데로 몰리게 흩뿌린다 — 그래야 탑이 아니라 봉긋한 더미가 된다
    const spread = 0.45 + 0.95 * Math.sqrt(Math.min(1, count / 150));
    const radiusLimit = BOWL_RADIUS - Math.max(hx, hy) - 0.1;
    const r = Math.min(radiusLimit, spread * Math.sqrt(-Math.log(1 - random() * 0.92)) * 0.5);
    const angle = random() * Math.PI * 2;
    let x = Math.cos(angle) * r;
    let z = Math.sin(angle) * r;
    const yaw = random() * Math.PI * 2;

    let fit = fitPlane(map, x, z, yaw, hx, hy);
    for (let step = 0; step < 18; step++) {
        const slope = Math.hypot(fit.a, fit.b);
        if (slope <= REPOSE) break;
        // 가파르면 비탈 아래로 조금 미끄러진다(높이가 낮아지는 쪽)
        x -= (fit.a / slope) * 0.07;
        z -= (fit.b / slope) * 0.07;
        const reach = Math.hypot(x, z);
        if (reach > radiusLimit) {
            x *= radiusLimit / reach;
            z *= radiusLimit / reach;
            fit = fitPlane(map, x, z, yaw, hx, hy);
            break;
        }
        fit = fitPlane(map, x, z, yaw, hx, hy);
    }

    // 조각이 누울 면의 방향 — 비탈을 따르되, 조금씩 흐트러뜨리고 일부는 비스듬히 기대게 한다
    const normal = new THREE.Vector3(-fit.a, 1, -fit.b).normalize();
    const leaning = random() < 0.12;
    const wobble = leaning ? 0.5 + random() * 0.45 : (random() - 0.5) * 0.24;
    const wobbleAxis = new THREE.Vector3(Math.cos(random() * Math.PI * 2), 0, Math.sin(random() * Math.PI * 2));
    const tilted = normal.clone().applyAxisAngle(wobbleAxis, wobble).normalize();
    const lift = leaning ? Math.max(hx, hy) * Math.sin(wobble) * 0.5 : 0;

    const quaternion = new THREE.Quaternion()
        .setFromUnitVectors(UP, tilted)
        .multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw))
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));

    const base = new THREE.Vector3(x, fit.c + lift, z);
    const position = base.clone().addScaledVector(tilted, hz + 0.004);

    // 덮은 칸의 높이를 올린다
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const reach = Math.hypot(hx, hy);
    for (let dz = -reach; dz <= reach; dz += CELL * 0.8) {
        for (let dx = -reach; dx <= reach; dx += CELL * 0.8) {
            // 칸 위치를 조각의 자리로 되돌려, 조각 안에 있는 칸만 올린다
            const u = dx * cos + dz * sin;
            const v = -dx * sin + dz * cos;
            if (Math.abs(u) > hx || Math.abs(v) > hy) continue;
            const top = fit.c + lift + fit.a * dx + fit.b * dz + hz * 2 + 0.004;
            map.raise(x + dx, z + dz, top);
        }
    }

    const spawn = new THREE.Vector3(x * 0.35, SPAWN_HEIGHT + random() * 0.4, z * 0.35);
    return {
        position,
        quaternion,
        spawn,
        spawnQuaternion: randomQuaternion(random),
        fall: Math.sqrt((2 * Math.max(0.1, spawn.y - position.y)) / GRAVITY),
    };
}

/** 모든 조각이 놓일 자리를 정한다. 씨앗이 같으면 같은 더미 */
export function placePieces(specs: readonly PieceSpec[], seed: number): FinalPose[] {
    const random = seeded(seed);
    const map = new HeightMap();
    return specs.map((spec) => place(spec, random, map, specs.length));
}

const smooth = (s: number) => s * s * (3 - 2 * s);

/**
 * 끝까지 쌓은 더미와 떨어지는 모습을 장면 기록으로 돌려준다(물리 계산 `simulatePile` 과 같은 모양).
 * 장면은 `STEPS_PER_FRAME × STEP_SECONDS` 초마다 한 장이다.
 */
export function stackPile(specs: readonly PieceSpec[], seed: number): Float32Array[] {
    const finals = placePieces(specs, seed);
    const every = spawnEvery(specs.length) * STEP_SECONDS;
    const frameSeconds = STEPS_PER_FRAME * STEP_SECONDS;
    const frames: Float32Array[] = [];
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();

    let end = 0;
    finals.forEach((pose, i) => {
        end = Math.max(end, i * every + pose.fall);
    });
    const frameCount = Math.ceil((end + 0.12) / frameSeconds) + 1;

    for (let f = 0; f < frameCount; f++) {
        const time = f * frameSeconds;
        const frame = new Float32Array(specs.length * POSE_SIZE);
        for (let i = 0; i < finals.length; i++) {
            const at = i * POSE_SIZE;
            const since = time - i * every;
            if (since < 0) continue;
            const pose = finals[i];
            const s = Math.min(1, since / pose.fall);
            if (s >= 1) {
                position.copy(pose.position);
                quaternion.copy(pose.quaternion);
            } else {
                // 높이는 자유 낙하, 가로 자리와 방향은 부드럽게 맞춰 간다
                const eased = smooth(s);
                position.set(
                    pose.spawn.x + (pose.position.x - pose.spawn.x) * eased,
                    pose.spawn.y - 0.5 * GRAVITY * since * since,
                    pose.spawn.z + (pose.position.z - pose.spawn.z) * eased,
                );
                quaternion.slerpQuaternions(pose.spawnQuaternion, pose.quaternion, 1 - (1 - s) * (1 - s));
            }
            frame[at] = position.x;
            frame[at + 1] = position.y;
            frame[at + 2] = position.z;
            frame[at + 3] = quaternion.x;
            frame[at + 4] = quaternion.y;
            frame[at + 5] = quaternion.z;
            frame[at + 6] = quaternion.w;
            frame[at + 7] = 1;
        }
        frames.push(frame);
    }
    return frames;
}
