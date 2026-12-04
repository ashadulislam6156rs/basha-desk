"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { WebsiteSettings } from "../api/website-content.api";

const MarketingSettingsContext = createContext<WebsiteSettings>({} as WebsiteSettings);

export function MarketingSettingsProvider({ children, settings }: { children: ReactNode; settings: WebsiteSettings }) {
  return <MarketingSettingsContext.Provider value={settings}>{children}</MarketingSettingsContext.Provider>;
}

export function useMarketingSettings() {
  return useContext(MarketingSettingsContext);
}
