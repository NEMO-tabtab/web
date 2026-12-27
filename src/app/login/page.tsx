"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { saveSession } from "@/lib/auth/session";

const API = process.env.NEXT_PUBLIC_API_URL;

type Provider = "kakao" | "google";

export default function Login() {
    const router = useRouter();

    const [loginId, setLoginId] = useState("");
    const [password, setPassword] = useState("");

    // 일반 로그인
    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            const res = await fetch(`${API}/api/user/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    loginId,
                    password,
                }),
            });

            const data = await res.json();

            if (!res.ok || !data.success || !data.data?.token) {
                throw new Error(data.message || "로그인 실패");
            }

            // 로그인 정보 세션 저장
            if (!saveSession(data.data)) {
                throw new Error("로그인 정보 저장에 실패했습니다.");
            }

            // 기존 저장 방식 정리
            localStorage.removeItem("token");
            localStorage.removeItem("user");

            alert("로그인 성공!");

            router.replace("/");
        } catch (error) {
            console.error("일반 로그인 실패:", error);

            alert(error instanceof Error ? error.message : "로그인 중 오류가 발생했습니다.");
        }
    };

    const handleSocialLogin = async (provider: Provider) => {
        try {
            const res = await fetch(`${API}/api/user/${provider}/login`);

            if (!res.ok) {
                throw new Error(`HTTP Error: ${res.status}`);
            }

            const loginUrl = (await res.text()).trim();
            console.log("Redirect URI:", new URL(loginUrl).searchParams.get("redirect_uri"));
            window.location.href = loginUrl;
        } catch (error) {
            console.error(`${provider} 로그인 실패:`, error);

            alert(provider === "kakao" ? "카카오 로그인에 실패했습니다." : "구글 로그인에 실패했습니다.");
        }
    };

    return (
        <main className="bg-brand-3 flex min-h-screen flex-col items-center justify-center">
            <article className="flex w-full max-w-md flex-col items-center gap-6 rounded-xl bg-white p-8 shadow-lg">
                <Image src="/logo.png" width={120} height={120} alt="logo" />

                <form onSubmit={handleLogin} className="flex w-full flex-col gap-4">
                    <input
                        type="text"
                        placeholder="아이디"
                        value={loginId}
                        onChange={(e) => setLoginId(e.target.value)}
                        className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                    />

                    <input
                        type="password"
                        placeholder="비밀번호"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                    />

                    <button type="submit" className="rounded-lg bg-black py-3 font-bold text-white hover:bg-gray-800">
                        로그인
                    </button>
                </form>

                <div className="flex w-full items-center gap-3">
                    <div className="h-px flex-1 bg-gray-200" />
                    <span className="text-xs text-gray-400">간편 로그인</span>
                    <div className="h-px flex-1 bg-gray-200" />
                </div>

                <div className="flex w-full flex-col gap-3">
                    <button
                        type="button"
                        onClick={() => handleSocialLogin("kakao")}
                        className="w-full rounded-lg bg-[#FEE500] py-3 font-bold text-black hover:bg-yellow-300"
                    >
                        카카오 로그인
                    </button>

                    <button
                        type="button"
                        onClick={() => handleSocialLogin("google")}
                        className="w-full rounded-lg border border-gray-300 bg-white py-3 font-bold text-gray-700 hover:bg-gray-100"
                    >
                        Google로 로그인
                    </button>
                </div>

                <button
                    type="button"
                    onClick={() => router.push("/signup")}
                    className="text-sm text-gray-500 hover:underline"
                >
                    회원가입
                </button>
            </article>
        </main>
    );
}
