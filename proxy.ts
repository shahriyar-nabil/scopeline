import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { demoMode, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";

/** Refreshes the session and sends signed-out visitors to the login page. Customer pages (/q, /c and /enquire) are left out. */
export async function proxy(request: NextRequest) {
  if (demoMode) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items) {
        items.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const onLogin = request.nextUrl.pathname === "/login";
  if (!data?.claims === onLogin) return response;

  const redirect = NextResponse.redirect(new URL(onLogin ? "/dashboard" : "/login", request.url));
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = { matcher: ["/((?!_next/|auth/|api/|fonts/|q/|c/|enquire/|icon.svg|favicon.ico).*)"] };
