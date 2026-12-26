"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function Login() {
  const [error, setError] = useState("");
  const signIn = async () => {
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback`, queryParams: { prompt: "select_account" } },
    });
    if (error) setError(error.message);
  };
  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-3">
      <h1 className="text-2xl font-semibold">Charting</h1>
      <button onClick={signIn} className="rounded bg-blue-600 px-4 py-2">Sign in with Google</button>
      <p className="text-sm opacity-60">This is a private app. Only the owner’s account can sign in.</p>
      {error && <p role="alert" className="text-red-400">{error}</p>}
    </main>
  );
}
