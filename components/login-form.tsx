"use client";

import Link from "next/link";
import { useState } from "react";
import { browserClient, demoMode } from "@/lib/supabase";

const OFFLINE = "Couldn't reach the server. Check your connection and try again.";

export function LoginForm({ linkFailed, startWithSignUp }: { linkFailed: boolean; startWithSignUp: boolean }) {
  const [signUp, setSignUp] = useState(startWithSignUp);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(linkFailed ? "That link has expired or was already used. Log in, or sign up again." : "");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: String(form.get("email")), password: String(form.get("password")) };
    setBusy(true);
    setMessage("");
    try {
      const { auth } = browserClient();
      const { data, error } = signUp
        ? await auth.signUp({ ...credentials, options: { emailRedirectTo: `${location.origin}/auth/callback`, data: { name: String(form.get("name")).trim() } } })
        : await auth.signInWithPassword(credentials);
      if (error) setMessage(error.name === "AuthRetryableFetchError" ? OFFLINE : error.message);
      else if (data.session) return location.assign("/dashboard");
      else setMessage("Check your email for a link to finish signing up.");
    } catch {
      setMessage(OFFLINE);
    }
    setBusy(false);
  }

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold">{signUp ? "Create your account" : "Log in to Scopeline"}</h1>
      {demoMode ? (
        <>
          <p className="my-4 text-muted">Look around with sample data. No account is needed, and your changes stay in this browser.</p>
          <Link href="/dashboard" className="btn btn-main w-full">Open the demo</Link>
        </>
      ) : (
        <form onSubmit={submit} className="mt-5 grid gap-4">
          {signUp && <p className="text-sm text-muted">Use the email address your admin invited. The first person to sign up becomes the admin.</p>}
          {signUp && <label className="text-sm font-medium">Your name
            <input name="name" autoComplete="name" maxLength={120} required className="field" />
          </label>}
          <label className="text-sm font-medium">Email
            <input name="email" type="email" autoComplete="email" required className="field" />
          </label>
          <label className="text-sm font-medium">Password
            <input name="password" type="password" minLength={signUp ? 8 : undefined} required className="field"
              autoComplete={signUp ? "new-password" : "current-password"} />
          </label>
          <p role="status" className="text-sm empty:hidden">{message}</p>
          <button disabled={busy} className="btn btn-main">{signUp ? "Create account" : "Log in"}</button>
          <button type="button" className="text-sm underline" onClick={() => { setSignUp(!signUp); setMessage(""); }}>
            {signUp ? "I already have an account" : "Create an account"}
          </button>
        </form>
      )}
    </div>
  );
}
