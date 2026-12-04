"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

export default function ChatPage() {
  const [who, setWho] = useState("Checking invite session…");
  const [ready, setReady] = useState(false);
  const [out, setOut] = useState("");

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/me");
      const body = (await res.json()) as {
        authenticated?: boolean;
        email?: string;
        ultronWired?: boolean;
      };
      if (!body.authenticated) {
        setWho("No active invite session. Redeem a one-time code first.");
        setReady(false);
        return;
      }
      setReady(true);
      setWho(
        body.ultronWired
          ? `Signed in as ${body.email}. Ultron backend is connected.`
          : `Signed in as ${body.email}. Invite gate is live; Ultron hosted backend still needs wiring by the owner.`,
      );
    })();
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOut("Thinking…");
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: form.get("message") }),
    });
    const body = (await res.json()) as { reply?: string; error?: string };
    setOut(body.reply || body.error || JSON.stringify(body));
  }

  return (
    <main className="shell wide">
      <p className="brand">Ultron_MS</p>
      <h1>Ask Ultron</h1>
      <p className="lede">{who}</p>
      {ready ? (
        <form onSubmit={onSubmit}>
          <label>
            Question
            <textarea
              name="message"
              rows={4}
              required
              placeholder="e.g. What is your opinion on Matangi Rubber IPO?"
            />
          </label>
          <button type="submit">Ask</button>
        </form>
      ) : null}
      {out ? <pre className="out">{out}</pre> : null}
      <p className="foot">
        <Link href="/">Redeem another invite</Link> · Research only
      </p>
    </main>
  );
}
