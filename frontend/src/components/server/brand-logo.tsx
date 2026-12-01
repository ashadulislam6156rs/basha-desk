import Image from "next/image";
import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
};

/** Server-safe brand image. Use this instead of manually referencing logo assets. */
export function BrandLogo({ className, priority = false }: BrandLogoProps) {
  return (
    <Image
      // স্বচ্ছ background এর কপি (মূল PNG এর সাদা background বাদ, margin কাটা); হালকা background এর জন্য।
      // গাঢ় background এ: সাদা চিপের উপর মূল লোগো, অথবা `brightness-0 invert` (সাদা mono)।
      src="/assets/logos/basha-desk-logo-transparent.png"
      alt="Basha Desk"
      width={1530}
      height={476}
      priority={priority}
      className={cn("h-auto w-52 object-contain", className)}
    />
  );
}
