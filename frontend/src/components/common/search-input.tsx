"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/ui-language";

/** টাইপ করা থামলে (debounce) onChange; বাইরে থেকে মান বদলালে (URL) সিঙ্ক থাকে। */
export function SearchInput({
  value,
  onChange,
  placeholder,
  delay = 350,
  className,
}: {
  value?: string;
  onChange: (value: string | undefined) => void;
  placeholder?: string;
  delay?: number;
  className?: string;
}) {
  const { t } = useT();
  const resolvedPlaceholder = placeholder ?? t("খুঁজুন…", "Search…");
  const [text, setText] = useState(value ?? "");
  // বাইরে থেকে মান বদলালে (URL/back বাটন) render এর সময়েই মিলিয়ে নেওয়া (effect ছাড়া)
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setText(value ?? "");
  }
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changeRef = useRef(onChange);
  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function handle(next: string) {
    setText(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => changeRef.current(next.trim() || undefined), delay);
  }

  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" value={text} onChange={(e) => handle(e.target.value)} placeholder={resolvedPlaceholder} aria-label={resolvedPlaceholder} className="h-9 pr-8 pl-9" />
      {text && (
        <button
          type="button"
          aria-label={t("মুছে ফেলুন", "Clear")}
          onClick={() => {
            setText("");
            if (timer.current) clearTimeout(timer.current);
            changeRef.current(undefined);
          }}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}
    </div>
  );
}
