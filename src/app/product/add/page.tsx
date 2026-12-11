"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

import { useWish } from "@/lib/db/hooks";

import ProductForm from "../components/ProductForm";

/**
 * 바코드 스캔에서 넘어오면 `?barcode=…` 로 바코드 칸을 채워 연다.
 * 찜의 "손에 넣었어요"에서 넘어오면 `?wish=…` 로 적어 둔 것을 채워 연다(#219).
 */
function AddProductForm() {
    const searchParams = useSearchParams();
    const wishId = searchParams.get("wish");
    const wish = useWish(wishId);

    // 입력 칸은 처음 만들 때 채우므로, 찜을 읽은 뒤에 만든다
    if (wishId && wish === undefined) return null;

    return (
        <ProductForm
            mode="add"
            initialBarcode={searchParams.get("barcode") ?? undefined}
            fromWish={(wishId && wish) || undefined}
        />
    );
}

export default function AddProduct() {
    // useSearchParams 는 정적 생성 화면에서 Suspense 경계가 있어야 한다
    return (
        <Suspense>
            <AddProductForm />
        </Suspense>
    );
}
