"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  async function copy() {
    const ok = await navigator.clipboard.writeText(text).then(() => true, () => false);
    setState(ok ? "done" : "failed");
    setTimeout(() => setState(""), 2500);
  }
  return <button type="button" onClick={copy} className="btn px-3">{state === "done" ? <Check size={16} /> : <Copy size={16} />}<span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Couldn’t copy" : label}</span></button>;
}
