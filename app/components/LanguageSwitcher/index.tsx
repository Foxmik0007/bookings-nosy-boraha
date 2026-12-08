"use client";

import { useLanguageSwitcherController } from "@/app/components/LanguageSwitcher/LanguageSwitcher.controller";
import { LanguageSwitcherView } from "@/app/components/LanguageSwitcher/LanguageSwitcher.view";

export function LanguageSwitcher() {
  const model = useLanguageSwitcherController();
  return <LanguageSwitcherView model={model} />;
}
