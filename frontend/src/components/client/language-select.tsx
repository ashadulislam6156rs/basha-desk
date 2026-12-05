"use client";

import type { AppLocale } from "@/lib/format";
import { useUiLanguage } from "@/lib/ui-language";
import { cn } from "@/lib/utils";

const OPTIONS: { value: AppLocale; label: string; title: string }[] = [
  { value: "bn", label: "বাংলা", title: "বাংলা" },
  { value: "en", label: "EN", title: "English" },
];

/** বাংলা | EN segmented toggle (Google Translate চালায়) — সক্রিয় ভাষা brand রঙে। নিজে অনুবাদ হয় না। */
export function LanguageSelect({ className }: { className?: string }) {
  const { language, setLanguage } = useUiLanguage();

  return (
    <div
      translate="no"
      role="radiogroup"
      aria-label={language === "en" ? "Language" : "ভাষা"}
      className={cn("notranslate inline-flex h-8 items-center rounded-full border border-border bg-muted/60 p-0.5 text-xs font-semibold", className)}
    >
      {OPTIONS.map((option) => {
        const active = option.value === language;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.title}
            onClick={() => setLanguage(option.value)}
            className={cn(
              "h-full rounded-full px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              option.value === "bn" && "font-bangla",
              active ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
