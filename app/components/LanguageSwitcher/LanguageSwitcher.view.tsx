"use client";

import type { LanguageSwitcherViewModel } from "@/app/components/LanguageSwitcher/languageSwitcher.types";

type LanguageSwitcherViewProps = {
  model: LanguageSwitcherViewModel;
};

export function LanguageSwitcherView({ model }: LanguageSwitcherViewProps) {
  return (
    <div
      role="group"
      aria-label={model.ariaLabel}
      className="inline-flex shrink-0 border border-zinc-300 text-sm"
    >
      {model.options.map((option) => {
        const active = option.code === model.locale;
        return (
          <button
            key={option.code}
            type="button"
            onClick={() => model.onLocaleChange(option.code)}
            aria-pressed={active}
            className={`px-2.5 py-1 font-medium transition-colors ${
              active
                ? "bg-zinc-900 text-white"
                : "bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
