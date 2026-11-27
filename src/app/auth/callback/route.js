import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../lib/supabaseServer";
import { getSafeNextPath } from "../../../lib/auth";

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const destination = getSafeNextPath(url.searchParams.get("next"));
  const supabase = await createServerSupabase();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const metadata = user.user_metadata || {};
        await supabase.from("profiles").upsert({
          id: user.id,
          username: metadata.username || user.email?.split("@")[0] || "user",
          display_name: metadata.display_name || metadata.full_name || metadata.name || null,
        }, { onConflict: "id", ignoreDuplicates: true });
      }
      return NextResponse.redirect(new URL(destination, url.origin));
    }
  }

  const login = new URL("/login", url.origin);
  login.searchParams.set("error", "auth_callback");
  if (url.searchParams.has("next")) login.searchParams.set("next", destination);
  return NextResponse.redirect(login);
}
