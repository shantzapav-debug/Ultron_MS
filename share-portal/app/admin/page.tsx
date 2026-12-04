"use client";

import { FormEvent, useState } from "react";

export default function AdminPage() {
  const [secret, setSecret] = useState("");
  const [codes, setCodes] = useState("");
  const [list, setList] = useState("");

  async function onMint(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const adminSecret = String(form.get("adminSecret") || "");
    setSecret(adminSecret);
    setCodes("Minting…");
    const res = await fetch("/api/admin/mint", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        adminSecret,
        count: Number(form.get("count") || 1),
        label: form.get("label") || undefined,
      }),
    });
    setCodes(JSON.stringify(await res.json(), null, 2));
  }

  async function onList() {
    const adminSecret = secret || window.prompt("Admin secret") || "";
    setSecret(adminSecret);
    setList("Loading…");
    const res = await fetch("/api/admin/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ adminSecret }),
    });
    setList(JSON.stringify(await res.json(), null, 2));
  }

  return (
    <main className="shell wide">
      <p className="brand">Ultron_MS · owner</p>
      <h1>Mint one-time invites</h1>
      <p className="lede">
        Codes are shown once. Share one code per friend. When they redeem, you
        see their email in the list — reshared codes fail.
      </p>
      <form onSubmit={onMint}>
        <label>
          Admin secret
          <input name="adminSecret" type="password" required />
        </label>
        <label>
          How many
          <input name="count" type="number" min={1} max={20} defaultValue={3} />
        </label>
        <label>
          Label (optional)
          <input name="label" placeholder="friends-dec-2026" />
        </label>
        <button type="submit">Mint codes</button>
      </form>
      {codes ? <pre className="out">{codes}</pre> : null}
      <button type="button" className="secondary" onClick={() => void onList()}>
        Refresh redemption list
      </button>
      {list ? <pre className="out">{list}</pre> : null}
    </main>
  );
}
