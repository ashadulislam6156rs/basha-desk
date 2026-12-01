"use client";

import { useEffect, useRef, type ElementType, type ReactNode } from "react";

export type RevealAnimation = "fade-up" | "fade-down" | "fade-left" | "fade-right" | "zoom-in" | "blur-in";

/**
 * Scroll এ ভেসে ওঠা (AOS এর মতো), কোনো বাইরের লাইব্রেরি ছাড়া: IntersectionObserver + CSS
 * (globals.css এ [data-reveal])। Observer সরাসরি DOM এ data-shown বসায়, তাই React re-render হয় না।
 * একবার দেখালে আর লুকায় না। reduced-motion এ CSS সাথে সাথে দেখায়; JS না থাকলে <noscript> স্টাইল।
 */
export function Reveal({
  children,
  animation = "fade-up",
  delay = 0,
  duration = 800,
  as: Tag = "div",
  className,
}: {
  children: ReactNode;
  animation?: RevealAnimation;
  delay?: number;
  duration?: number;
  as?: ElementType;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = () => el.setAttribute("data-shown", "true");
    if (typeof IntersectionObserver === "undefined") {
      show();
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          show();
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      data-reveal={animation}
      className={className}
      style={{ "--reveal-delay": `${delay}ms`, "--reveal-duration": `${duration}ms` } as React.CSSProperties}
    >
      {children}
    </Tag>
  );
}
