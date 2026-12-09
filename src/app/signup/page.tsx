"use client";

import Script from "next/script";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { NemoLogo } from "@/components/NemoLogo";
import { Button, Card, Checkbox, Divider, Heading, Input, RadioGroup, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { ServerWakeNotice } from "@/components/common/ServerWakeNotice";
import { checkLoginId, signup, type SignupInput } from "@/lib/api/auth";
import { describeApiError, isAnswerLost } from "@/lib/api/errors";
import { useServerWake } from "@/lib/api/useServerWake";
import { EXTERNAL_LINK_PROPS, LEGAL_DOCS } from "@/lib/legal";

const AGREE_REQUIRED = "약관과 개인정보처리방침에 동의해야 가입할 수 있어요.";
/** 가입 요청은 보냈는데 답을 받지 못했을 때 — 서버가 늦게 처리했을 수 있어 "안 됐다"고 말할 수 없다 */
const SIGNUP_ANSWER_LOST = "가입이 됐는지 확인하지 못했어요.";

const GENDER_OPTIONS = [
    { value: "M", label: "남자" },
    { value: "F", label: "여자" },
] as const;

type FormType = {
    loginId: string;
    password: string;
    passwordConfirm: string;
    nickname: string;
    email: string;
    gender: string;
    zipcode: string;
    address: string;
    addressSub: string;
};

interface DaumPostcodeData {
    userSelectedType: "R" | "J";
    roadAddress: string;
    jibunAddress: string;
    zonecode: string;
}

interface DaumPostcodeOptions {
    oncomplete: (data: DaumPostcodeData) => void;
}

declare global {
    interface Window {
        daum?: {
            Postcode: new (options: DaumPostcodeOptions) => {
                open: () => void;
            };
        };
    }
}
type ErrorType = Partial<Record<keyof FormType, string>>;

export default function SignupPage() {
    const router = useRouter();
    // 화면을 열 때 서버를 깨워 두고, 보낼 때 아직 깨는 중이면 깨어날 때까지 기다린다(#307)
    const wake = useServerWake();

    const [dataForm, setForm] = useState<FormType>({
        loginId: "",
        password: "",
        passwordConfirm: "",
        nickname: "",
        email: "",
        gender: "",
        zipcode: "",
        address: "",
        addressSub: "",
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<ErrorType>({});
    /** 특정 칸이 아니라 제출 전체의 문제 (서버 오류, 확인 안 된 입력) */
    const [formError, setFormError] = useState<string | null>(null);
    const [isDone, setIsDone] = useState(false);
    /** 같은 입력을 그대로 다시 보내 볼 만한 실패인가 — 서버 문제일 때만 '다시 시도'를 보인다 */
    const [canRetry, setCanRetry] = useState(false);
    /** 사용자가 서버를 기다리다 그만뒀다 */
    const [stopped, setStopped] = useState(false);
    /** 답을 받지 못한 가입의 아이디. 서버가 늦게 처리해 이미 가입됐을 수 있다 */
    const [maybeCreated, setMaybeCreated] = useState<string | null>(null);
    /** 서버에 물어본 아이디 중복 여부. unknown = 아직 안 물었거나 서버가 답하지 못함 */
    const [idCheck, setIdCheck] = useState<{ loginId: string; result: "available" | "taken" } | null>(null);
    /** 약관·개인정보처리방침 동의. 서버의 가입 요청에는 동의 칸이 없어 화면에서만 확인한다 */
    const [agreed, setAgreed] = useState(false);
    const [agreeError, setAgreeError] = useState<string | null>(null);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;

        setFormError(null);
        if (name === "loginId") setIdCheck(null);

        setForm((prev) => ({
            ...prev,
            [name]: value,
        }));

        const errorMessage = validateField(name as keyof FormType, value);

        setErrors((prev) => ({
            ...prev,
            [name]: errorMessage,

            ...(name === "password" && dataForm.passwordConfirm
                ? {
                      passwordConfirm: value === dataForm.passwordConfirm ? "" : "비밀번호가 일치하지 않습니다.",
                  }
                : {}),
        }));
    };

    const validateField = (name: keyof FormType, value: string) => {
        let message = "";

        switch (name) {
            case "loginId":
                if (!value.trim()) {
                    message = "아이디를 입력해주세요.";
                } else if (value.length < 4) {
                    message = "아이디는 4자 이상 입력해주세요.";
                } else if (value.length > 20) {
                    message = "아이디는 20자 이하로 입력해주세요.";
                } else if (!/^[a-zA-Z0-9]+$/.test(value)) {
                    message = "아이디는 영문과 숫자만 사용할 수 있습니다.";
                }
                break;

            case "password":
                if (!value) {
                    message = "비밀번호를 입력해주세요.";
                } else if (value.length < 8) {
                    message = "비밀번호는 8자 이상 입력해주세요.";
                } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(value)) {
                    message = "비밀번호는 영문과 숫자를 포함해야 합니다.";
                }
                break;

            case "passwordConfirm":
                if (!value) {
                    message = "비밀번호 확인을 입력해주세요.";
                } else if (value !== dataForm.password) {
                    message = "비밀번호가 일치하지 않습니다.";
                }
                break;

            case "nickname":
                if (!value.trim()) {
                    message = "닉네임을 입력해주세요.";
                } else if (value.length < 2) {
                    message = "닉네임은 2자 이상 입력해주세요.";
                } else if (value.length > 12) {
                    message = "닉네임은 12자 이하로 입력해주세요.";
                }
                break;

            case "email":
                if (!value.trim()) {
                    message = "이메일을 입력해주세요.";
                } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                    message = "올바른 이메일 형식이 아닙니다.";
                }
                break;

            case "addressSub":
                if (!value.trim()) {
                    message = "상세주소를 입력해주세요.";
                }
                break;
        }

        return message;
    };

    /**
     * 아이디 칸을 떠날 때 서버에 중복을 물어본다. 서버가 답하지 못하면(꺼짐·지연) 조용히 넘어간다 —
     * 가입을 누를 때 서버가 다시 확인하므로 여기서 막지 않는다.
     */
    const handleLoginIdBlur = async () => {
        const loginId = dataForm.loginId;
        if (validateField("loginId", loginId) || idCheck?.loginId === loginId) return;

        try {
            const result = await checkLoginId(loginId);
            setIdCheck({ loginId, result });
        } catch {
            setIdCheck(null);
        }
    };

    const isIdTaken = idCheck?.loginId === dataForm.loginId && idCheck.result === "taken";
    const isIdAvailable = idCheck?.loginId === dataForm.loginId && idCheck.result === "available";

    const validate = () => {
        const newErrors: ErrorType = {};

        // 아이디
        if (!dataForm.loginId.trim()) {
            newErrors.loginId = "아이디를 입력해주세요.";
        } else if (dataForm.loginId.length < 4) {
            newErrors.loginId = "아이디는 4자 이상 입력해주세요.";
        } else if (dataForm.loginId.length > 20) {
            newErrors.loginId = "아이디는 20자 이하로 입력해주세요.";
        } else if (!/^[a-zA-Z0-9]+$/.test(dataForm.loginId)) {
            newErrors.loginId = "아이디는 영문과 숫자만 사용할 수 있습니다.";
        }

        // 비밀번호
        if (!dataForm.password) {
            newErrors.password = "비밀번호를 입력해주세요.";
        } else if (dataForm.password.length < 8) {
            newErrors.password = "비밀번호는 8자 이상 입력해주세요.";
        } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(dataForm.password)) {
            newErrors.password = "비밀번호는 영문과 숫자를 포함해야 합니다.";
        }

        // 비밀번호 확인
        if (!dataForm.passwordConfirm) {
            newErrors.passwordConfirm = "비밀번호 확인을 입력해주세요.";
        } else if (dataForm.password !== dataForm.passwordConfirm) {
            newErrors.passwordConfirm = "비밀번호가 일치하지 않습니다.";
        }

        // 닉네임
        if (!dataForm.nickname.trim()) {
            newErrors.nickname = "닉네임을 입력해주세요.";
        } else if (dataForm.nickname.length < 2) {
            newErrors.nickname = "닉네임은 2자 이상 입력해주세요.";
        } else if (dataForm.nickname.length > 12) {
            newErrors.nickname = "닉네임은 12자 이하로 입력해주세요.";
        }

        // 이메일
        if (!dataForm.email.trim()) {
            newErrors.email = "이메일을 입력해주세요.";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dataForm.email)) {
            newErrors.email = "올바른 이메일 형식이 아닙니다.";
        }

        // 성별
        if (!dataForm.gender) {
            newErrors.gender = "성별을 선택해주세요.";
        }

        // 주소
        if (!dataForm.zipcode) {
            newErrors.zipcode = "주소를 검색해주세요.";
        }

        if (!dataForm.address) {
            newErrors.address = "주소를 검색해주세요.";
        }

        if (!dataForm.addressSub.trim()) {
            newErrors.addressSub = "상세주소를 입력해주세요.";
        }

        setErrors(newErrors);

        return Object.keys(newErrors).length === 0;
    };

    const handleAddressSearch = () => {
        if (!window.daum) {
            setErrors((prev) => ({
                ...prev,
                zipcode: "주소 검색을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.",
            }));
            return;
        }

        new window.daum.Postcode({
            oncomplete: function (data: DaumPostcodeData) {
                let address = "";

                if (data.userSelectedType === "R") {
                    address = data.roadAddress;
                } else {
                    address = data.jibunAddress;
                }

                setForm((prev) => ({
                    ...prev,
                    zipcode: data.zonecode,
                    address,
                }));

                setErrors((prev) => ({
                    ...prev,
                    zipcode: "",
                    address: "",
                }));
            },
        }).open();
    };

    const handleSubmit = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (isSubmitting) return;

        // 전체 유효성 검사 — 통과하기 전에 제출 상태로 올리면
        // 여기서 빠져나갈 때 버튼이 로딩인 채로 영영 잠긴다.
        // validate 는 칸마다 오류를 표시하므로 동의 여부와 상관없이 먼저 부른다
        const isValid = validate();
        if (!agreed) setAgreeError(AGREE_REQUIRED);
        if (!isValid || isIdTaken || !agreed) {
            setFormError("입력 내용을 확인해 주세요.");
            return;
        }

        setFormError(null);
        setCanRetry(false);
        setStopped(false);
        setIsSubmitting(true);

        // 잠든 서버에 가입을 바로 보내면 시간 초과가 나고, 서버가 늦게 처리했는지 알 수 없게 된다. 깨어난 뒤에 보낸다
        const woke = await wake.waitUntilAwake();
        if (woke.status !== "awake") {
            if (woke.status === "stopped") {
                setStopped(true);
            } else {
                setFormError(woke.notice.message);
                setCanRetry(woke.notice.retryable);
            }
            setIsSubmitting(false);
            return;
        }

        try {
            // 비밀번호 확인은 화면에서만 쓴다 — 서버로 보내지 않는다
            const dto: SignupInput = {
                loginId: dataForm.loginId,
                password: dataForm.password,
                nickname: dataForm.nickname,
                email: dataForm.email,
                gender: dataForm.gender,
                zipcode: dataForm.zipcode,
                address: dataForm.address,
                addressSub: dataForm.addressSub,
            };
            await signup(dto);
            setIsDone(true);
        } catch (err) {
            if (isAnswerLost(err)) {
                // 요청은 갔는데 답을 받지 못했다 — 서버가 늦게 처리해 가입이 됐을 수 있다
                setMaybeCreated(dataForm.loginId);
                // 방금 '쓸 수 있는 아이디'라고 한 말은 더는 맞지 않을 수 있다
                setIdCheck(null);
                setFormError(SIGNUP_ANSWER_LOST);
                setCanRetry(true);
            } else {
                const notice = describeApiError(err);
                setFormError(notice.message);
                setCanRetry(notice.retryable);
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            {/* handleAddressSearch 가 window.daum 을 찾는다 — 이 스크립트가 빠지면 주소 검색이 통째로 죽는다 */}
            <Script
                src="https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js"
                strategy="afterInteractive"
            />

            <main className="flex min-h-[70vh] items-center justify-center px-4 py-12">
                <Card padding="md" className="w-full max-w-md space-y-6">
                    {/* 로그인 화면과 같은 표지 — 심볼 로고 + 낙서 밑줄 제목 */}
                    <div className="flex flex-col items-center gap-3">
                        <NemoLogo size={72} />
                        <Heading level={1} className="scribble">
                            회원가입
                        </Heading>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                        {/* 계정 정보 */}
                        <div className="space-y-4">
                            <Input
                                id="signup-id"
                                name="loginId"
                                label="아이디"
                                placeholder="영문·숫자 4~20자"
                                value={dataForm.loginId}
                                onChange={handleChange}
                                onBlur={() => void handleLoginIdBlur()}
                                error={errors.loginId || (isIdTaken ? "이미 쓰고 있는 아이디예요." : undefined)}
                                hint={isIdAvailable ? "쓸 수 있는 아이디예요." : undefined}
                                autoComplete="username"
                            />
                            <Input
                                id="signup-password"
                                type="password"
                                name="password"
                                label="비밀번호"
                                value={dataForm.password}
                                onChange={handleChange}
                                error={errors.password}
                                hint="영문과 숫자를 섞어 8자 이상"
                                autoComplete="new-password"
                            />
                            <Input
                                id="signup-password-confirm"
                                type="password"
                                name="passwordConfirm"
                                label="비밀번호 확인"
                                value={dataForm.passwordConfirm}
                                onChange={handleChange}
                                error={errors.passwordConfirm}
                                /* 일치 신호는 초록이 아니라 먹 — 이 시스템의 유일한 포인트 컬러는 볼터치다 */
                                hint={
                                    dataForm.passwordConfirm && dataForm.password === dataForm.passwordConfirm
                                        ? "비밀번호가 일치합니다."
                                        : undefined
                                }
                                autoComplete="new-password"
                            />

                            {/* 이름은 받지 않는다(#396) — 앱에서 부르는 이름은 닉네임 하나다 */}
                            <Input
                                id="signup-nickname"
                                name="nickname"
                                label="닉네임"
                                placeholder="2~12자"
                                value={dataForm.nickname}
                                onChange={handleChange}
                                error={errors.nickname}
                                autoComplete="nickname"
                            />

                            <Input
                                id="signup-email"
                                type="email"
                                name="email"
                                label="이메일"
                                placeholder="nemo@example.com"
                                value={dataForm.email}
                                onChange={handleChange}
                                error={errors.email}
                                autoComplete="email"
                            />

                            <RadioGroup
                                name="gender"
                                label="성별"
                                options={GENDER_OPTIONS}
                                value={dataForm.gender}
                                onChange={handleChange}
                                error={errors.gender}
                            />
                        </div>

                        {/* 주소 묶음 — 옅은 구분선에 라벨을 걸어 구역만 나눈다 */}
                        <Divider label="주소" />

                        <div className="space-y-4">
                            {/* 왜 받는지를 칸 가까이에 적는다(#396). 쓰이는 이유만 적고, 보이는 범위는 확인 전이라 쓰지 않는다 */}
                            <Text size="xs" tone="muted">
                                주변 가챠샵을 추천해 드리려고 주소를 받아요.
                            </Text>

                            <div className="flex items-end gap-2">
                                <div className="min-w-0 flex-1">
                                    <Input
                                        id="signup-zipcode"
                                        name="zipcode"
                                        label="우편번호"
                                        placeholder="검색으로 채워집니다"
                                        value={dataForm.zipcode}
                                        onClick={handleAddressSearch}
                                        readOnly
                                        className="cursor-pointer"
                                        autoComplete="postal-code"
                                    />
                                </div>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={handleAddressSearch}
                                    className="shrink-0"
                                >
                                    주소검색
                                </Button>
                            </div>

                            <Input
                                id="signup-address"
                                name="address"
                                label="주소"
                                placeholder="검색으로 채워집니다"
                                value={dataForm.address}
                                onClick={handleAddressSearch}
                                readOnly
                                className="cursor-pointer"
                                autoComplete="address-line1"
                            />

                            {/* 우편번호와 주소는 검색 한 번에 같이 채워진다 —
                                오류도 칸마다가 아니라 묶음 하나로 알린다.
                                (검색 버튼이 낀 줄에서는 칸 안의 오류 문구가 버튼 정렬을 밀어낸다) */}
                            {(errors.zipcode || errors.address) && (
                                <p className="text-xs text-danger">{errors.zipcode || errors.address}</p>
                            )}

                            <Input
                                id="signup-address-sub"
                                name="addressSub"
                                label="상세주소"
                                placeholder="동·호수"
                                value={dataForm.addressSub}
                                onChange={handleChange}
                                error={errors.addressSub}
                                autoComplete="address-line2"
                            />
                        </div>

                        {/* 약관 동의. 문서 링크를 체크 칸의 라벨 안에 넣으면 링크를 누를 때 체크까지 바뀔 수 있어
                            라벨 밖 다음 줄에 둔다 */}
                        <div>
                            <Checkbox
                                id="signup-agree"
                                boxed
                                label={
                                    <span className="break-keep">
                                        서비스 이용약관과 개인정보처리방침에 동의해요 (필수)
                                    </span>
                                }
                                checked={agreed}
                                onChange={(e) => {
                                    setAgreed(e.target.checked);
                                    setAgreeError(null);
                                    setFormError(null);
                                }}
                                aria-required
                                aria-invalid={agreeError ? true : undefined}
                                aria-describedby={agreeError ? "signup-agree-error" : undefined}
                            />
                            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                                {LEGAL_DOCS.map((doc) => (
                                    <a
                                        key={doc.key}
                                        href={doc.href}
                                        {...EXTERNAL_LINK_PROPS}
                                        className="font-bold text-ink underline underline-offset-4"
                                    >
                                        {doc.label} 보기
                                        <span className="sr-only"> (새 창에서 열림)</span>
                                    </a>
                                ))}
                            </p>
                            {agreeError && (
                                <span id="signup-agree-error" className="mt-1.5 block text-xs text-danger">
                                    {agreeError}
                                </span>
                            )}
                        </div>

                        {formError && (
                            <Text size="sm" tone="danger" weight="bold" role="alert">
                                {formError}
                            </Text>
                        )}

                        {/* 서버 문제로 실패했을 때만 — 입력은 지우지 않았으니 같은 내용으로 다시 보낸다 */}
                        {formError && canRetry && !isSubmitting && (
                            <Button type="button" variant="outline" size="sm" onClick={() => void handleSubmit()}>
                                다시 시도
                            </Button>
                        )}

                        {/* 답을 받지 못한 가입 — 이미 가입됐다면 다시 보내면 '이미 쓰는 아이디'가 나온다. 로그인으로 안내한다 */}
                        {maybeCreated !== null && maybeCreated === dataForm.loginId && (
                            <div className="space-y-1 rounded-nemo bg-cream px-3 py-3">
                                <Text size="sm" weight="bold">
                                    가입이 됐을 수 있어요
                                </Text>
                                <Text size="xs" tone="muted" className="break-keep">
                                    서버가 늦게 처리했다면 ‘{maybeCreated}’로 이미 가입됐을 수 있어요. 먼저 로그인해
                                    보고, 로그인이 안 되면 다시 시도해 주세요. ‘이미 쓰는 아이디’라는 말이 나와도 같은
                                    뜻일 수 있어요.
                                </Text>
                                <Link
                                    href="/login"
                                    className="inline-block text-[13px] font-bold text-ink underline underline-offset-4"
                                >
                                    로그인하러 가기
                                </Link>
                            </div>
                        )}

                        {stopped && !isSubmitting && (
                            <Text size="xs" tone="muted" role="status" className="break-keep">
                                기다리기를 멈췄어요. 서버는 계속 깨어나는 중이에요. 잠시 뒤 회원가입을 다시 눌러 주세요.
                            </Text>
                        )}

                        <ServerWakeNotice since={wake.waitingSince} onCancel={wake.cancel} />

                        <Button type="submit" size="lg" fullWidth isLoading={isSubmitting}>
                            {isSubmitting ? "만드는 중…" : "회원가입"}
                        </Button>
                    </form>

                    {/* 로그인으로 돌아가기는 보조 동작 — 텍스트 링크로 둔다 */}
                    <p className="text-center text-[13px] text-ink-soft">
                        이미 계정이 있나요?{" "}
                        <Link href="/login" className="font-bold text-ink underline underline-offset-4">
                            로그인
                        </Link>
                    </p>
                </Card>
            </main>

            <Modal
                open={isDone}
                onClose={() => router.push("/login")}
                title="가입이 끝났어요"
                footer={<Button onClick={() => router.push("/login")}>로그인하러 가기</Button>}
            >
                <Text size="sm">방금 만든 아이디로 로그인해 주세요.</Text>
            </Modal>
        </>
    );
}
