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
      src="/assets/logos/basha-desk-logo.png"
      alt="Basha Desk"
      width={600}
      height={320}
      priority={priority}
      className={cn("h-auto w-52 object-contain", className)}
    />
  );
}
