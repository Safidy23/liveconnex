import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isConfigured, publicEnv } from "@/lib/env";

const PRIVATE = ["/feed", "/messages", "/contacts", "/notifications", "/profile", "/settings", "/u", "/reset-password", "/library", "/people", "/posts", "/groups", "/favorites", "/trash"];

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isPrivate = PRIVATE.some((p) => path === p || path.startsWith(`${p}/`));
  const toLogin = () => NextResponse.redirect(new URL("/login", request.url));
  if (!isConfigured) return isPrivate ? toLogin() : NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(publicEnv.url, publicEnv.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user && isPrivate) return toLogin();
  if (user && (path === "/login" || path === "/signup")) return NextResponse.redirect(new URL("/feed", request.url));
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"] };
