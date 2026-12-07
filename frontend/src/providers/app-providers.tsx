"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { ApiError } from "@/lib/api/api-error";
import { useAuth } from "@/features/auth/hooks/use-auth";

type Theme = "light" | "dark" | "system";
type ThemeContextValue = { theme: Theme; resolvedTheme: "light" | "dark"; setTheme: (theme: Theme) => void };
const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function AppProviders({ children }: Readonly<{ children: ReactNode }>) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: (failureCount, error) => failureCount < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500), refetchOnWindowFocus: false }, mutations: { retry: 0 } } }));
  return <QueryClientProvider client={queryClient}><ThemeProvider>{children}</ThemeProvider></QueryClientProvider>;
}

function ThemeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { user, updateProfile } = useAuth({ loadProfile: false });
  const [theme, setThemeState] = useState<Theme>("system");
  const [systemTheme, setSystemTheme] = useState<"light" | "dark">("light");
  const resolvedTheme = theme === "system" ? systemTheme : theme;
  const setTheme = useCallback((nextTheme: Theme) => {
    setThemeState(nextTheme);
    try {
      localStorage.setItem("theme", nextTheme);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "light" || saved === "dark" || saved === "system") setThemeState(saved);
    } catch {}
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemTheme(media.matches ? "dark" : "light");
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const syncedUserId = useRef<string | null>(null);
  useEffect(() => {
    // Apply the server theme only once per user; later changes come from local toggles.
    if (!user?.id || syncedUserId.current === user.id) return;
    syncedUserId.current = user.id;
    if (user.theme === "light" || user.theme === "dark" || user.theme === "system") {
      setThemeState(user.theme);
      try { localStorage.setItem("theme", user.theme); } catch {}
    }
  }, [user?.id, user?.theme]);

  useEffect(() => {
    const resolved = theme === "system" ? resolvedTheme : theme;
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(resolved);
    document.documentElement.style.colorScheme = resolved;
  }, [resolvedTheme]);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistTheme = useCallback((nextTheme: Theme) => {
    setTheme(nextTheme);
    if (!user) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void updateProfile({ theme: nextTheme }).catch(() => {});
    }, 600);
  }, [setTheme, updateProfile, user]);
  const themeValue = useMemo(() => ({ theme, resolvedTheme, setTheme: persistTheme }), [theme, resolvedTheme, persistTheme]);
  return (
    <ThemeContext.Provider value={themeValue}>
      {children}
      <Toaster richColors closeButton position="top-right" />
    </ThemeContext.Provider>
  );
}
