"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FirebaseError } from "firebase/app";
import {
  ConfirmationResult,
  inMemoryPersistence,
  RecaptchaVerifier,
  setPersistence,
  signInWithPhoneNumber,
  signOut,
  User,
} from "firebase/auth";
import { ArrowLeft, LockKeyhole, Phone, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/lib/api-client";
import {
  useCompletePatientRegistration,
  usePatientSessionBootstrap,
  useVerifyFirebasePhone,
} from "@/features/patient-auth/hooks";
import { usePatientAuthStore } from "@/features/patient-auth/store";
import { getFirebasePhoneAuth } from "@/lib/firebase-client";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { currentMessages, useI18n } from "@/i18n/provider";
import { presentError } from "@/i18n/errors";
import type { Messages } from "@/i18n/messages";

const phoneRegex = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;

type PT = Messages["patientAuth"];

function buildSchemas(t: PT) {
  return {
    phone: z.object({
      phone: z.string().trim().regex(phoneRegex, t.phoneInvalidVn),
    }),
    otp: z.object({
      otp: z.string().regex(/^\d{4,8}$/, t.otpFormat),
    }),
    registration: z.object({
      fullName: z.string().trim().min(2, t.fullNameRequired),
      gender: z.enum(["", "MALE", "FEMALE", "OTHER"]),
      birthday: z.string(),
      email: z.union([z.literal(""), z.string().email(t.emailInvalid)]),
      address: z.string(),
      identityNumber: z.string(),
      emergencyContact: z.string(),
    }),
  };
}
type Schemas = ReturnType<typeof buildSchemas>;

type PhoneValues = z.infer<Schemas["phone"]>;
type OtpValues = z.infer<Schemas["otp"]>;
type RegistrationValues = z.infer<Schemas["registration"]>;

function errorText(error: unknown, all: Messages = currentMessages()): string {
  const t = all.patientAuth;
  if (error instanceof FirebaseError) {
    return t.firebase[error.code] ?? t.firebaseGeneric;
  }
  return error instanceof ApiError
    ? presentError(error, t.generic, all, { 401: t.verificationFailed, 409: t.alreadyRegistered })
    : t.generic;
}

function toFirebasePhone(phone: string): string {
  const trimmed = phone.trim();
  return trimmed.startsWith("0") ? `+84${trimmed.slice(1)}` : trimmed;
}

export default function PatientLoginPage() {
  const router = useRouter();
  const { t: all, locale } = useI18n();
  const t = all.patientAuth;
  const schemas = useMemo(() => buildSchemas(t), [t]);
  usePatientSessionBootstrap();
  const initialized = usePatientAuthStore((state) => state.isInitialized);
  const patient = usePatientAuthStore((state) => state.patient);
  const [otpPhone, setOtpPhone] = useState<string | null>(null);
  const [registrationToken, setRegistrationToken] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isConfirmingOtp, setIsConfirmingOtp] = useState(false);
  const [recaptchaVerifier, setRecaptchaVerifier] = useState<RecaptchaVerifier | null>(null);
  const verifyFirebasePhone = useVerifyFirebasePhone();
  const completeRegistration = useCompletePatientRegistration();

  const phoneForm = useForm<PhoneValues>({ resolver: zodResolver(schemas.phone) });
  const otpForm = useForm<OtpValues>({ resolver: zodResolver(schemas.otp) });
  const registrationForm = useForm<RegistrationValues>({
    resolver: zodResolver(schemas.registration),
    defaultValues: {
      fullName: "",
      gender: "",
      birthday: "",
      email: "",
      address: "",
      identityNumber: "",
      emergencyContact: "",
    },
  });

  useEffect(() => {
    if (initialized && patient) router.replace("/patient");
  }, [initialized, patient, router]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(
      () => setSecondsLeft((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  useEffect(() => {
    return () => {
      recaptchaVerifier?.clear();
    };
  }, [recaptchaVerifier]);

  const sendFirebaseOtp = async (phone: string) => {
    setFirebaseError(null);
    setIsSendingOtp(true);
    try {
      const auth = getFirebasePhoneAuth();
      await setPersistence(auth, inMemoryPersistence);
      // SMS text follows the interface language; verification itself is unchanged.
      auth.languageCode = locale;
      if (auth.currentUser) await signOut(auth);
      recaptchaVerifier?.clear();
      const verifier = new RecaptchaVerifier(
        auth,
        "firebase-recaptcha-container",
        { size: "invisible" },
      );
      setRecaptchaVerifier(verifier);
      const confirmation = await signInWithPhoneNumber(
        auth,
        toFirebasePhone(phone),
        verifier,
      );
      setConfirmationResult(confirmation);
      setFirebaseUser(null);
      setOtpPhone(phone);
      setSecondsLeft(60);
    } catch (error) {
      recaptchaVerifier?.clear();
      setRecaptchaVerifier(null);
      setFirebaseError(errorText(error));
    } finally {
      setIsSendingOtp(false);
    }
  };

  const sendOtp = ({ phone }: PhoneValues) => sendFirebaseOtp(phone);

  const verifyOtp = async ({ otp }: OtpValues) => {
    if (!otpPhone || !confirmationResult) return;
    setFirebaseError(null);
    setIsConfirmingOtp(true);
    try {
      const auth = getFirebasePhoneAuth();
      const verifiedUser = firebaseUser ?? (await confirmationResult.confirm(otp)).user;
      setFirebaseUser(verifiedUser);
      const firebaseIdToken = await verifiedUser.getIdToken(true);
      const result = await verifyFirebasePhone.mutateAsync({
        action: "VERIFY_FIREBASE_PHONE",
        firebaseIdToken,
      });
      await signOut(auth);
      if ("requiresRegistration" in result) {
        setRegistrationToken(result.registrationToken);
      }
    } catch (error) {
      setFirebaseError(errorText(error));
    } finally {
      setIsConfirmingOtp(false);
    }
  };

  const submitRegistration = (values: RegistrationValues) => {
    if (!registrationToken) return;
    completeRegistration.mutate({
      action: "COMPLETE_REGISTRATION",
      registrationToken,
      fullName: values.fullName.trim(),
      gender: values.gender || undefined,
      birthday: values.birthday || undefined,
      email: values.email || undefined,
      address: values.address || undefined,
      identityNumber: values.identityNumber || undefined,
      emergencyContact: values.emergencyContact || undefined,
    });
  };

  const resetPhone = () => {
    setOtpPhone(null);
    setRegistrationToken(null);
    setConfirmationResult(null);
    setFirebaseUser(null);
    setFirebaseError(null);
    setSecondsLeft(0);
    verifyFirebasePhone.reset();
    otpForm.reset();
    recaptchaVerifier?.clear();
    setRecaptchaVerifier(null);
    try {
      const auth = getFirebasePhoneAuth();
      if (auth.currentUser) void signOut(auth);
    } catch {
      // Firebase chưa cấu hình thì không có phiên client cần xoá.
    }
  };

  const resendOtp = async () => {
    if (!otpPhone || secondsLeft > 0) return;
    await sendFirebaseOtp(otpPhone);
  };

  const stage = registrationToken ? "REGISTER" : otpPhone ? "OTP" : "PHONE";

  return (
    <main className="min-h-dvh bg-slate-50 px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="mx-auto max-w-md">
        <div className="flex justify-end pt-1">
          <LanguageSwitcher />
        </div>
        <div className="mb-8 flex items-center justify-center gap-3 pt-4">
          <Image src="/logo.png" alt={t.logoAlt} width={48} height={48} className="size-12" priority />
          <div>
            <p className="text-xl font-bold text-sky-900">Chilling Hospital</p>
            <p className="text-xs text-sky-600">{t.tagline}</p>
          </div>
        </div>

        <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
          <div className="bg-gradient-to-br from-sky-700 to-sky-800 px-6 py-7 text-white">
            <span className="grid size-11 place-items-center rounded-2xl bg-white/15">
              {stage === "PHONE" ? <Phone className="size-5" /> : stage === "OTP" ? <LockKeyhole className="size-5" /> : <UserRound className="size-5" />}
            </span>
            <h1 className="mt-4 text-2xl font-bold tracking-tight">
              {t.titles[stage]}
            </h1>
            <p className="mt-2 text-sm leading-6 text-sky-100">
              {stage === "PHONE"
                ? t.phoneIntro
                : stage === "OTP"
                  ? t.otpSent(otpPhone ?? "")
                  : t.registerIntro}
            </p>
          </div>

          <div className="p-5 sm:p-6">
            {stage === "PHONE" ? (
              <form onSubmit={phoneForm.handleSubmit(sendOtp)} className="space-y-5" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="patient-phone">{t.phone}</Label>
                  <Input id="patient-phone" inputMode="tel" autoComplete="tel" placeholder="0901 234 567" className="h-12 rounded-xl text-base focus-visible:ring-sky-500" {...phoneForm.register("phone")} />
                  {phoneForm.formState.errors.phone ? <p className="text-xs text-red-600">{phoneForm.formState.errors.phone.message}</p> : <p className="text-xs text-slate-500">{t.phoneHint}</p>}
                </div>
                <p className="text-[11px] leading-5 text-slate-500">{t.smsNotice}</p>
                {firebaseError ? <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{firebaseError}</p> : null}
                <Button id="firebase-phone-submit" type="submit" size="lg" className="w-full rounded-xl bg-sky-700 hover:bg-sky-800" isLoading={isSendingOtp}>{t.continue}</Button>
              </form>
            ) : stage === "OTP" ? (
              <>
                <button type="button" onClick={resetPhone} className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500"><ArrowLeft className="size-4" /> {t.changePhone}</button>
                <form onSubmit={otpForm.handleSubmit(verifyOtp)} className="space-y-5" noValidate>
                  <div className="space-y-2">
                    <Label htmlFor="patient-otp">{t.otp}</Label>
                    <Input id="patient-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="••••••" className="h-14 rounded-xl text-center text-xl font-bold tracking-[0.35em] focus-visible:ring-sky-500" {...otpForm.register("otp")} />
                    {otpForm.formState.errors.otp ? <p className="text-xs text-red-600">{otpForm.formState.errors.otp.message}</p> : null}
                  </div>
                  {firebaseError ? <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{firebaseError}</p> : null}
                  <Button type="submit" size="lg" className="w-full rounded-xl bg-sky-700 hover:bg-sky-800" isLoading={isConfirmingOtp || verifyFirebasePhone.isPending}>{t.confirmOtp}</Button>
                </form>
                <div className="mt-5 text-center text-xs text-slate-500">
                  {secondsLeft > 0 ? <span>{t.resendIn(secondsLeft)}</span> : <button type="button" className="font-semibold text-sky-700" onClick={resendOtp} disabled={isSendingOtp}>{t.resend}</button>}
                </div>
              </>
            ) : (
              <form onSubmit={registrationForm.handleSubmit(submitRegistration)} className="space-y-4" noValidate>
                <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-800">{t.verifiedBefore}<strong>{otpPhone}</strong>{t.verifiedAfter}</div>
                <div className="space-y-2">
                  <Label htmlFor="patient-full-name">{t.fullName} <span className="text-red-500">*</span></Label>
                  <Input id="patient-full-name" autoComplete="name" className="h-11 rounded-xl" placeholder={t.fullNamePlaceholder} {...registrationForm.register("fullName")} />
                  {registrationForm.formState.errors.fullName ? <p className="text-xs text-red-600">{registrationForm.formState.errors.fullName.message}</p> : null}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2"><Label htmlFor="patient-gender">{t.gender}</Label><Select id="patient-gender" className="h-11 rounded-xl" {...registrationForm.register("gender")}><option value="">{t.notSelected}</option><option value="MALE">{t.genders.MALE}</option><option value="FEMALE">{t.genders.FEMALE}</option><option value="OTHER">{t.genders.OTHER}</option></Select></div>
                  <div className="space-y-2"><Label htmlFor="patient-birthday">{t.birthday}</Label><Input id="patient-birthday" type="date" className="h-11 rounded-xl px-2" {...registrationForm.register("birthday")} /></div>
                </div>
                <div className="space-y-2"><Label htmlFor="patient-email">{t.email}</Label><Input id="patient-email" type="email" autoComplete="email" className="h-11 rounded-xl" placeholder={t.emailPlaceholder} {...registrationForm.register("email")} />{registrationForm.formState.errors.email ? <p className="text-xs text-red-600">{registrationForm.formState.errors.email.message}</p> : null}</div>
                <div className="space-y-2"><Label htmlFor="patient-identity">{t.identity}</Label><Input id="patient-identity" inputMode="numeric" className="h-11 rounded-xl" {...registrationForm.register("identityNumber")} /></div>
                <div className="space-y-2"><Label htmlFor="patient-address">{t.address}</Label><Input id="patient-address" autoComplete="street-address" className="h-11 rounded-xl" {...registrationForm.register("address")} /></div>
                <div className="space-y-2"><Label htmlFor="patient-emergency">{t.emergency}</Label><Input id="patient-emergency" inputMode="tel" className="h-11 rounded-xl" {...registrationForm.register("emergencyContact")} /></div>
                {completeRegistration.isError ? <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{errorText(completeRegistration.error, all)}</p> : null}
                <Button type="submit" size="lg" className="w-full rounded-xl bg-sky-700 hover:bg-sky-800" isLoading={completeRegistration.isPending}>{t.createProfile}</Button>
              </form>
            )}
          </div>
        </section>

        <div id="firebase-recaptcha-container" />

        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-sky-100 bg-white p-3.5 text-xs leading-5 text-slate-600">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-sky-700" />
          {t.otpWarning}
        </div>
        <p className="mt-6 text-center text-xs text-slate-500">{t.staffPrompt} <Link href="/login" className="font-semibold text-sky-700">{t.staffLink}</Link></p>
      </div>
    </main>
  );
}
