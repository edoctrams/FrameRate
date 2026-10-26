
import { supabase } from "./supabase";

// Get the currently signed-in Supabase user
export async function getCurrentUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    console.error("Error getting current user:", error.message);
    return null;
  }

  return user;
}

// Check whether a user is signed in
export async function isSignedIn() {
  const user = await getCurrentUser();
  return Boolean(user);
}

// Register a new user
export async function registerUser({
  name,
  username,
  email,
  password,
}) {
  const cleanUsername = username.trim().replace(/^@/, "");
  const cleanName = name.trim();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/auth/callback`,
      data: {
        username: cleanUsername,
        display_name: cleanName,
      },
    },
  });

  if (error) {
    return { data: null, error };
  }

  // When email confirmation is disabled Supabase returns a session immediately.
  // The database trigger in the migration creates profiles for both cases.
  return { data, error: null };
}

// Sign in an existing user
export async function loginUser(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { data: null, error };
  }

  return { data, error: null };
}

// Sign out
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  return { error: error || null };
}

export async function signInWithGoogle(redirectTo) {
  const callback = new URL("/auth/callback", window.location.origin);
  if (redirectTo) callback.searchParams.set("next", redirectTo);
  return supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString() },
  });
}

export function getSafeNextPath(value, fallback = "/dashboard-new") {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return fallback;
  }
  return value;
}
