import * as THREE from "three";

import { findHoleCenter, type Point } from "./trace";

/** 그림 한 장(0~1)이 놓이는 정사각형의 한 변(세계 크기) */
export const SQUARE = 0.82;
/** 아크릴의 두께 */
export const THICKNESS = 0.05;

const HOLE_RADIUS = 0.028;

/** 키링 모양의 세밀함. 가벼운 화질은 모서리 깎기와 고리의 면 수를 줄인다 */
export interface KeyringDetail {
    /** 가장자리를 둥글게 깎는가 */
    bevel: boolean;
    /** 고리의 둘레 쪽·단면 쪽 조각 수 */
    ring: readonly [number, number];
}

export interface KeyringGeometry {
    /** 앞뒤 면(0번 재질)과 옆 면(1번 재질)이 있는 아크릴 판 */
    plate: THREE.BufferGeometry;
    /** 구멍에 걸린 고리. 구멍을 낼 자리가 없으면 null */
    ring: THREE.BufferGeometry | null;
    /** 물리 계산에 쓸 감싸는 상자의 절반 크기 */
    half: [number, number, number];
}

/** 윤곽(0~1, 위가 y 큰 쪽)으로 아크릴 키링의 모양을 만든다 */
export function buildKeyring(outline: readonly Point[], detail: KeyringDetail): KeyringGeometry {
    const points = outline.map((p) => new THREE.Vector2(p.x, p.y));
    if (THREE.ShapeUtils.isClockWise(points)) points.reverse();
    const shape = new THREE.Shape(points);

    const holeCenter = findHoleCenter(outline, HOLE_RADIUS / SQUARE, 0.012);
    if (holeCenter) {
        const hole = new THREE.Path();
        hole.absarc(holeCenter.x, holeCenter.y, HOLE_RADIUS / SQUARE, 0, Math.PI * 2, true);
        shape.holes.push(hole);
    }

    const depth = THICKNESS / SQUARE;
    const bevel = 0.012;
    // 앞뒷면의 그림 좌표(UV)는 윤곽의 x, y 그대로 — 그림 한 장이 0~1에 놓여 있기 때문이다
    const plate = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: detail.bevel,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 1,
        curveSegments: 12,
    });
    plate.translate(-0.5, -0.5, -depth / 2);
    plate.scale(SQUARE, SQUARE, SQUARE);

    plate.computeBoundingBox();
    const box = plate.boundingBox!;
    // 상자는 판보다 조금 작게 잡는다 — 동그란 모서리까지 감싸면 조각 사이에 빈틈이 크게 떠 보인다
    const half: [number, number, number] = [
        ((box.max.x - box.min.x) / 2) * 0.82,
        ((box.max.y - box.min.y) / 2) * 0.82,
        (box.max.z - box.min.z) / 2,
    ];

    let ring: THREE.BufferGeometry | null = null;
    if (holeCenter) {
        const holeY = (holeCenter.y - 0.5) * SQUARE;
        const holeX = (holeCenter.x - 0.5) * SQUARE;
        const topY = box.max.y;
        // 고리는 구멍을 지나 판의 위쪽 가장자리를 감싼다 — 판 옆(y-z 면)에서 보면 둥근 고리
        const bottom = holeY - HOLE_RADIUS * 0.5;
        const top = Math.max(topY, holeY + HOLE_RADIUS) + 0.022;
        const ry = (top - bottom) / 2;
        const rz = THICKNESS / 2 + 0.03;
        const tube = 0.18;
        const torus = new THREE.TorusGeometry(1, tube, detail.ring[1], detail.ring[0]);
        torus.rotateY(Math.PI / 2);
        torus.scale(0.009 / tube, ry, rz);
        torus.translate(holeX, (top + bottom) / 2, 0);
        ring = torus;
    }

    return { plate, ring, half };
}

/** 그림 캔버스로 앞뒷면 재질을 만든다 */
export function createTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, maxAnisotropy);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    return texture;
}
