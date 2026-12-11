"use client";

import { useRouter } from "next/navigation";

import { Tabs } from "@/components/common/Tabs";
import { productListHref } from "@/lib/productSearch";

type GoodsTab = "owned" | "wish";

/** 굿즈 칸의 두 갈래 — 가진 것 / 찜(#218). 서로 다른 화면이라 누르면 옮겨 간다 */
export function GoodsSwitch({ current }: { current: GoodsTab }) {
    const router = useRouter();

    return (
        <Tabs<GoodsTab>
            aria-label="가진 것과 찜"
            variant="underline"
            items={[
                { value: "owned", label: "가진 것" },
                { value: "wish", label: "찜" },
            ]}
            value={current}
            onChange={(next) => {
                // 가진 것으로 돌아갈 때는 보던 검색어·필터를 그대로 연다
                if (next !== current) router.push(next === "wish" ? "/product/wish" : productListHref());
            }}
        />
    );
}
