import type { Locale } from "@/app/i18n/dictionaries";

export type LanguageOption = {
  code: Locale;
  label: string;
};

export type LanguageSwitcherViewModel = {
  locale: Locale;
  options: LanguageOption[];
  ariaLabel: string;
  onLocaleChange: (locale: Locale) => void;
};
