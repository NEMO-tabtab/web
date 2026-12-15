"use client";

import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";
import { reservesNavSpace } from "@/lib/navTabs";

/**
 * 본문을 감싸는 칸. 좁은 화면에서는 떠 있는 하단 메뉴 자리(`pb-16`)를 비워 두고, 넓은 화면(`sm` 이상)은 메뉴가 왼쪽
 * 세로 막대라서 비우지 않는다. 메뉴를 숨기는 몰입 화면에서는 어느 쪽도 비우지 않는다(#497) — 화면 아래에 붙는 저장 바가
 * 화면 끝에 닿게.
 */
export default function ContentFrame({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    return <div className={cn("w-full min-w-0 flex-1", reservesNavSpace(pathname) && "pb-16 sm:pb-0")}>{children}</div>;
}
