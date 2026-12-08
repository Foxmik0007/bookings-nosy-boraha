"use client";

import { LOCALES, type Locale } from "@/app/i18n/dictionaries";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { LanguageSwitcherViewModel } from "@/app/components/LanguageSwitcher/languageSwitcher.types";

export function useLanguageSwitcherController(): LanguageSwitcherViewModel {
  const { locale, setLocale, t } = useI18n();

  return {
    locale,
    ariaLabel: t("language.label"),
    options: LOCALES.map((item) => ({
      code: item.code,
      label: t(
        item.code === "en" ? "locale.short.en" : "locale.short.fr"
      ),
    })),
    onLocaleChange: (next: Locale) => setLocale(next),
  };
}
