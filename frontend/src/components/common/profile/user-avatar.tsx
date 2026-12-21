"use client";

import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-28 text-4xl",
} as const;

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? "?") +
    (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")
  ).toUpperCase();
};

/**
 * প্রোফাইল ছবি: ছবি থাকলে (version != null) cookie-সহ লোড করে দেখায়, নইলে নামের আদ্যক্ষর।
 * ছবি private, তাই <img src=url> নয় — axios দিয়ে blob এনে data URL বানানো হয়। version বদলালে নতুন করে আনে।
 */
export function UserAvatar({
  name,
  version,
  scope,
  load,
  size = "md",
  className,
}: {
  name: string;
  version: string | null | undefined;
  scope: "tenant" | "platform";
  load: () => Promise<Blob>;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const { data } = useQuery({
    queryKey: ["avatar", scope, version],
    queryFn: async () => blobToDataUrl(await load()),
    enabled: Boolean(version),
    staleTime: Infinity,
    retry: false,
  });
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-secondary font-semibold text-secondary-foreground",
        SIZES[size],
        className,
      )}
    >
      {version && data ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, cookie-authenticated image; next/image cannot fetch it
        <img src={data} alt={name} className="size-full object-cover" />
      ) : (
        <span aria-hidden="true">{initialsOf(name)}</span>
      )}
    </span>
  );
}
