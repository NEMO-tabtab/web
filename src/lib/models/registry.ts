import registry from "./registry.json";

/*
 * 기기 안에서 도는 모델과 실행 파일의 목록(#340). 새 모델을 더할 때는 registry.json 에 한 줄을 더하고 받는 방식을 고른다.
 * next.config.mjs 도 이 파일을 읽는다 — 설치 때 함께 받을 것(install)만 서비스 워커의 사전 캐시에 넣는다.
 *
 * 받는 방식(delivery)
 *  - install    앱 파일과 함께 설치 때 받는다. 크기가 작거나 모두가 쓰는 모델.
 *  - background 앱을 쓰다 한가할 때, Wi-Fi 에서 조용히 받아 둔다. 크거나 일부만 쓰는 모델.
 *  - demand     쓰려고 할 때 받는다(사용자가 누를 때). 아주 크거나 드물게 쓰는 모델.
 *
 * 보통은 앱 주소의 파일이고 서비스 워커가 받은 것을 담는다. 다른 사이트의 파일처럼 서비스 워커가 담지 않는 것은
 * `fetcher` 에 받아 담는 쪽을 적는다 — sam: MobileSAM(src/lib/cutout/mobileSam.ts 가 해시를 확인하고 직접 담는다, #465).
 */

export type Delivery = "install" | "background" | "demand";

export const DELIVERIES: readonly Delivery[] = ["install", "background", "demand"];

export interface ModelFile {
    /** 앱 주소 기준 경로(fetcher 가 있으면 전체 주소). 파일 이름에 해시나 버전이 있어 내용이 바뀌면 주소도 바뀐다 */
    url: string;
    bytes: number;
}

export interface ModelAsset {
    id: string;
    label: string;
    delivery: Delivery;
    /** 서비스 워커 대신 받아 담는 쪽. 없으면 화면이 fetch 만 하고 서비스 워커가 담는다 */
    fetcher?: "sam";
    /** 받은 것을 담는 캐시 이름(sw.ts, fetcher 가 있으면 그쪽의 이름) */
    cache: string;
    files: readonly ModelFile[];
}

export const MODEL_ASSETS = registry.assets as readonly ModelAsset[];

export const assetBytes = (asset: ModelAsset): number => asset.files.reduce((sum, file) => sum + file.bytes, 0);

export const findAsset = (id: string): ModelAsset => {
    const found = MODEL_ASSETS.find((asset) => asset.id === id);
    if (!found) throw new Error(`모델 목록에 없어요: ${id}`);
    return found;
};
