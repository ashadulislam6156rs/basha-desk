"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { AppLocale } from "@/lib/format";

/**
 * UI ভাষা — Google Website Translator দিয়ে।
 *
 *  - App সবসময় বাংলায় render হয় (source language = bn)।
 *  - "EN" বাছলে Google Translate পুরো পেজ English এ অনুবাদ করে।
 *  - পছন্দ `googtrans` cookie তে থাকে ("/bn/en" = English); বাংলায় ফিরলে cookie মুছে reload।
 *
 * ⚠ Google Website Translator commercial site এর জন্য officially supported নয়; `.goog-te-combo`
 *   Google এর internal class — যেকোনো সময় বদলাতে পারে। স্থায়ী সমাধান: i18n / Cloud Translation API।
 *
 * `t()` / `tr()` আগের i18n চেষ্টার অংশ — এখন সবসময় বাংলা অংশ ফেরত দেয়, যাতে Google একই
 * বাংলা লেখা থেকে অনুবাদ করে (দুইবার অনুবাদ হয় না)।
 */
export const SOURCE_LANGUAGE: AppLocale = "bn";
const COOKIE = "googtrans";
const EVENT = "basha:ui-language-change";

function readCookie(): AppLocale {
  if (typeof document === "undefined") return "bn";
  const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]*)/);
  return match && decodeURIComponent(match[1]).endsWith("/en") ? "en" : "bn";
}

function writeCookie(value: string | null) {
  const host = window.location.hostname;
  const domains = [undefined, host, host.includes(".") ? `.${host.split(".").slice(-2).join(".")}` : undefined];
  for (const domain of domains) {
    const scope = `path=/;${domain ? ` domain=${domain};` : ""}`;
    document.cookie = value
      ? `${COOKIE}=${value}; ${scope}`
      : `${COOKIE}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; ${scope}`;
    if (value) break; // set শুধু current host এ; মোছার সময় সব জায়গা থেকে
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** Google Translate এখন কোন ভাষা দেখাচ্ছে। */
export function getUiLanguage(): AppLocale {
  return readCookie();
}

export function setUiLanguage(next: AppLocale) {
  if (next === "bn") {
    // Original বাংলায় ফেরা: cookie মুছে reload (Google এর DOM পরিবর্তন পুরো সরাতে)।
    writeCookie(null);
    window.location.reload();
    return;
  }
  writeCookie(`/${SOURCE_LANGUAGE}/${next}`);
  window.dispatchEvent(new Event(EVENT));
  const combo = document.querySelector<HTMLSelectElement>(".goog-te-combo");
  if (combo) {
    combo.value = next;
    combo.dispatchEvent(new Event("change", { bubbles: true }));
  } else {
    // Widget এখনো তৈরি হয়নি — cookie সেট আছে, reload এ Google নিজেই অনুবাদ করবে।
    window.location.reload();
  }
}

export function useUiLanguage() {
  const language = useSyncExternalStore(subscribe, getUiLanguage, () => "bn" as AppLocale);
  const setLanguage = useCallback((next: AppLocale) => setUiLanguage(next), []);
  return { language, setLanguage };
}

/** ভাষা অনুযায়ী একটি বেছে নেয়। */
export function pick(language: AppLocale, bn: string, en: string) {
  return language === "en" ? en : bn;
}

/** সবসময় বাংলা (source) — Google অনুবাদ করে। */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- English অংশ রাখা হয়েছে ভবিষ্যৎ i18n এর জন্য
export function tr(bn: string, _en?: string) {
  return bn;
}

/** সবসময় বাংলা (source) — Google অনুবাদ করে। */
export function useT() {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const t = useCallback((bn: string, _en?: string) => bn, []);
  return useMemo(() => ({ t, language: SOURCE_LANGUAGE }), [t]);
}
