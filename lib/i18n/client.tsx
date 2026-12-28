"use client";

import { createContext, useCallback, useContext } from "react";
import { translate, type Locale, type Translate } from ".";

const LocaleContext = createContext<Locale>("fr");

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);

export function useT(): Translate {
  const locale = useLocale();
  return useCallback<Translate>((text, params) => translate(locale, text, params), [locale]);
}
