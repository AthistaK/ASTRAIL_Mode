import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Smartphone, User } from "lucide-react";
import type { AuthUser, LanguageCode } from "../types/v2";
import { apiV2, setStoredToken } from "../services/apiV2";
import { getLocale } from "../i18n/locale";
import { AstrailMark } from "../components/AstrailMark";

interface AuthScreenProps {
  language: LanguageCode;
  onAuthenticated: (user: AuthUser, isNewUser: boolean) => void;
  onBack: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  language,
  onAuthenticated,
  onBack,
}) => {
  const al = getLocale(language).auth;
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedName = fullName.trim();
    if (!cleanedName) {
      setError(al.errName);
      return;
    }

    const digits = phone.replace(/\D/g, "");
    const local10 =
      digits.length === 12 && digits.startsWith("91")
        ? digits.slice(2)
        : digits.length === 11 && digits.startsWith("0")
          ? digits.slice(1)
          : digits;

    if (!/^[6-9]\d{9}$/.test(local10)) {
      setError(al.errPhone);
      return;
    }

    setLoading(true);
    try {
      const res = await apiV2.guestEntry(cleanedName, local10, language);
      setStoredToken(res.access_token);
      onAuthenticated(res.user, true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to start your session. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F1FC] px-4 py-10">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={onBack}
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#575570] hover:text-[#25234A] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          {al.back}
        </button>

        <div className="rounded-2xl border border-[#E8E4F3] bg-white p-7 sm:p-8 shadow-[0_8px_28px_-12px_rgba(21,50,75,0.12)]">
          <div className="flex items-center gap-3">
            <AstrailMark className="h-10 w-10" />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#25234A]">
                {al.heading}
              </h1>
              <p className="text-xs text-[#77758A]">
                {al.subtitle}
              </p>
            </div>
          </div>

          <form onSubmit={handleContinue} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="passenger-name"
                className="block text-xs font-bold text-[#3F3D57] mb-1.5"
              >
                {al.nameLabel}
              </label>
              <div className="flex items-center rounded-xl border border-[#DDD7F0] bg-white focus-within:border-[#7053D6] focus-within:ring-2 focus-within:ring-[#7053D6]/15 transition-shadow">
                <span className="pl-3.5 pr-2 text-[#77758A]">
                  <User className="h-4 w-4" />
                </span>
                <input
                  id="passenger-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={al.namePlaceholder}
                  maxLength={40}
                  className="flex-1 rounded-r-xl py-2.5 pr-3.5 text-sm font-medium text-[#25234A] placeholder:text-[#96A9B5] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="passenger-phone"
                className="block text-xs font-bold text-[#3F3D57] mb-1.5"
              >
                {al.phoneLabel}
              </label>
              <div className="flex items-center rounded-xl border border-[#DDD7F0] bg-white focus-within:border-[#7053D6] focus-within:ring-2 focus-within:ring-[#7053D6]/15 transition-shadow">
                <span className="flex items-center gap-1.5 rounded-l-xl border-r border-[#E8E4F3] bg-[#FAF9FD] px-3 py-2.5 text-sm font-bold text-[#25234A]">
                  <Smartphone className="h-4 w-4 text-[#7053D6]" />
                  +91
                </span>
                <input
                  id="passenger-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={(e) =>
                    setPhone(e.target.value.replace(/[^\d\s]/g, "").slice(0, 12))
                  }
                  placeholder={al.phonePlaceholder}
                  className="flex-1 rounded-r-xl px-3.5 py-2.5 text-sm font-semibold text-[#25234A] placeholder:text-[#96A9B5] focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-[#F3C6BE] bg-[#FDECE9] px-3.5 py-2.5 text-xs font-semibold text-[#9C2F20]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#7053D6] py-3 text-sm font-bold text-white hover:bg-[#5740B5] disabled:opacity-60 transition-colors"
            >
              {loading ? al.entering : al.continue}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
