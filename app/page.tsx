"use client";

import { BookingForm } from "@/app/components/BookingForm";
import { LanguageSwitcher } from "@/app/components/LanguageSwitcher";
import { useI18n } from "@/app/i18n/I18nProvider";

export default function Home() {
  const { t } = useI18n();

  return (
    <div className="flex flex-1 flex-col items-center px-6 py-12 sm:px-10">
      <div className="w-full max-w-xl">
        <header className="mb-10 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
              {t("home.title")}
            </h1>
            <p className="mt-2 text-sm text-zinc-600">{t("home.subtitle")}</p>
          </div>
          <LanguageSwitcher />
        </header>
        <BookingForm />
      </div>
    </div>
  );
}
