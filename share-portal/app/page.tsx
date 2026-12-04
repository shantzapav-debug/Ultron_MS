"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function RedeemPage() {
  const router = useRouter();
  const [status, setStatus] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("Redeeming…");
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/redeem", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: form.get("code"),
        email: form.get("email"),
      }),
    });
    const body = (await res.json()) as { hint?: string; error?: string; message?: string };
    if (!res.ok) {
      setStatus(body.hint || body.error || "Could not redeem this code.");
      return;
    }
    setStatus(body.message || "Redeemed");
    router.push("/chat");
  }

  return (
    <main className="shell">
      <p className="brand">Ultron_MS</p>
      <h1>Redeem your one-time invite</h1>
      <p className="lede">
        Each invite code works once. Enter your email so the owner can see who
        activated access. Used codes cannot be reshared.
      </p>
      <form onSubmit={onSubmit}>
        <label>
          Invite code
          <input name="code" autoComplete="off" required placeholder="Paste code" />
        </label>
        <label>
          Your email
          <input name="email" type="email" required placeholder="you@example.com" />
        </label>
        <button type="submit">Redeem &amp; continue</button>
      </form>
      {status ? <p className="status">{status}</p> : null}
      <p className="foot">Not a financial adviser · Research framing only</p>
    </main>
  );
}
