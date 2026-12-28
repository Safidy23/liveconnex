import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { LOCALE_COOKIE, toLocale, translate, type Translate } from ".";

export const getLocale = cache(async () => toLocale((await cookies()).get(LOCALE_COOKIE)?.value));

export async function getT(): Promise<Translate> {
  const locale = await getLocale();
  return (text, params) => translate(locale, text, params);
}
