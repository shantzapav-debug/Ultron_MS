create table if not exists invites (
  id text primary key,
  code_hash text not null unique,
  label text,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  redeemed_at timestamptz,
  redeemed_email text,
  redeemed_by_ip text
);

create table if not exists sessions (
  id text primary key,
  invite_id text not null references invites(id),
  email text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists invites_redeemed_email_idx on invites (redeemed_email);
create index if not exists sessions_invite_id_idx on sessions (invite_id);
