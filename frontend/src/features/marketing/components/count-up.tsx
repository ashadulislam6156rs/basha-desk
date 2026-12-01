"use client";

import { useEffect, useRef } from "react";

const BN = "০১২৩৪৫৬৭৮৯";
const bn = (n: number) => String(n).replace(/\d/g, (d) => BN[Number(d)]);

/**
 * ভিউতে এলে ০ থেকে গুনে ওঠে (বাংলা অঙ্কে)।
 * HTML এ শুরু থেকেই আসল সংখ্যা থাকে (SEO, JS ব্যর্থ, পুরনো browser এ "০" নয়); animation সম্ভব
 * হলে তবেই ০ এ নামিয়ে গোনা শুরু। DOM সরাসরি বদলায়, তাই React re-render হয় না।
 */
export function CountUp({ to, suffix = "", duration = 1600 }: { to: number; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const set = (n: number) => {
      el.textContent = `${bn(n)}${suffix}`;
    };
    let frame = 0;
    let started = false;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || started) return;
        started = true;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          set(Math.round(to * (1 - Math.pow(1 - t, 3))));
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        set(0);
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      set(to);
    };
  }, [to, suffix, duration]);

  return (
    <span ref={ref} className="tabular-nums" data-count-to={to} data-count-suffix={suffix}>
      {bn(to)}
      {suffix}
    </span>
  );
}
