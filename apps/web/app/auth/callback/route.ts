import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSiteUrl } from "../../../src/lib/site-url";

function safeNext(value: string | null) {
  return value?.startsWith("/") && !value.startsWith("//") ? value : "/library";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const destination = new URL(safeNext(url.searchParams.get("next")), getSiteUrl(request.url));
  if (!code) {
    destination.pathname = "/sign-in";
    destination.searchParams.set("error", "missing-auth-code");
    return NextResponse.redirect(destination);
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    destination.pathname = "/sign-in";
    destination.searchParams.set("error", "auth-not-configured");
    return NextResponse.redirect(destination);
  }
  const cookieStore = await cookies();
  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (items: Array<{ name: string; value: string; options: CookieOptions }>) =>
        items.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    destination.pathname = "/sign-in";
    destination.searchParams.set("error", "confirmation-failed");
  }
  return NextResponse.redirect(destination);
}
