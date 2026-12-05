"use client";

import { useEffect } from "react";
import { SOURCE_LANGUAGE } from "@/lib/ui-language";

/**
 * Google Website Translator (hidden widget)। একবারই render করুন — workspace shell এ।
 * ভাষা বদলানো হয় <LanguageSelect /> থেকে (.goog-te-combo দিয়ে)।
 */
declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: { translate?: { TranslateElement: new (options: Record<string, unknown>, elementId: string) => unknown } };
  }
}

const ELEMENT_ID = "google_translate_element";
const SCRIPT_ID = "google-translate-script";

/**
 * Google Translate text node গুলো <font> এ মুড়ে দেয়; তখন React removeChild/insertBefore করতে
 * গিয়ে "node is not a child" error এ পুরো পেজ crash করে। পরিচিত workaround: ভুল parent হলে চুপচাপ এড়িয়ে যাওয়া।
 */
function patchDomForTranslate() {
  const proto = Node.prototype as Node & { __bashaPatched?: boolean };
  if (proto.__bashaPatched) return;
  proto.__bashaPatched = true;
  const removeChild = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return removeChild.call(this, child) as T;
  };
  const insertBefore = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, reference: Node | null): T {
    if (reference && reference.parentNode !== this) return node;
    return insertBefore.call(this, node, reference) as T;
  };
}

export function GoogleTranslate() {
  useEffect(() => {
    patchDomForTranslate();

    // Google এর উপরের "অনুবাদিত: ইংরেজি" banner সরানো ও body offset reset (CSS এর পাশাপাশি fallback)
    const hideBanner = () => {
      document.querySelectorAll<HTMLElement>("body > .skiptranslate, iframe.skiptranslate, iframe[id$='.container']").forEach((el) => {
        if (el.style.display !== "none") el.style.setProperty("display", "none", "important");
      });
      if (document.body.style.top) document.body.style.top = "";
    };
    hideBanner();
    const observer = new MutationObserver(hideBanner);
    observer.observe(document.body, { childList: true, attributes: true, attributeFilter: ["style"] });

    const init = () => {
      const host = document.getElementById(ELEMENT_ID);
      if (window.google?.translate && host && host.childElementCount === 0) {
        new window.google.translate.TranslateElement({ pageLanguage: SOURCE_LANGUAGE, includedLanguages: "bn,en", autoDisplay: false }, ELEMENT_ID);
      }
    };
    window.googleTranslateElementInit = init;

    if (window.google?.translate) {
      init();
    } else if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      script.onerror = () => console.error("Google Translate script failed to load");
      document.body.appendChild(script);
    }
    return () => observer.disconnect();
  }, []);

  // Google এর নিজস্ব selector off-screen রাখা হয়েছে
  return <div id={ELEMENT_ID} aria-hidden="true" className="pointer-events-none fixed top-0 -left-[9999px] opacity-0" />;
}
