import fs from "node:fs";
import path from "node:path";
import tls from "node:tls";

export type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  to: string[];
};

export type SendEmailInput = {
  subject: string;
  text: string;
  html?: string;
  to?: string | string[];
};

/** Load KEY=VALUE pairs from a local .env if present (does not override existing env). */
export function loadLocalEnv(cwd = process.cwd()): void {
  const file = path.join(cwd, ".env");
  if (!fs.existsSync(file)) return;
  const raw = fs.readFileSync(file, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] == null || process.env[key] === "") {
      process.env[key] = value;
    }
  }
}

export function parseRecipients(value: string | string[] | undefined): string[] {
  if (!value) return [];
  const raw = Array.isArray(value) ? value.join(",") : value;
  return raw
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.includes("@"));
}

export function readSmtpConfig(): SmtpConfig {
  loadLocalEnv();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "") ?? "";
  const to = parseRecipients(process.env.EMAIL_TO?.trim() || user);
  const from = process.env.EMAIL_FROM?.trim() || user;
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT ?? "465");

  if (!user || !pass) {
    throw new Error(
      "SMTP_USER and SMTP_PASS must be set (local .env or hosting secrets).",
    );
  }
  if (to.length === 0) {
    throw new Error("EMAIL_TO (or SMTP_USER) must be set.");
  }

  return { host, port, user, pass, from: from!, to };
}

function encodeAuth(user: string, pass: string): string {
  return Buffer.from(`\0${user}\0${pass}`, "utf8").toString("base64");
}

function toBase64Lines(text: string): string {
  return Buffer.from(text, "utf8")
    .toString("base64")
    .replace(/(.{76})/g, "$1\r\n");
}

function buildMime(options: {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html?: string;
  messageId: string;
}): string {
  const toHeader = options.to.map((addr) => `<${addr}>`).join(", ");
  const subject = options.subject.replace(/[\r\n]+/g, " ");

  if (!options.html) {
    return (
      `From: Ultron_MS <${options.from}>\r\n` +
      `To: ${toHeader}\r\n` +
      `Subject: ${subject}\r\n` +
      `MIME-Version: 1.0\r\n` +
      `Content-Type: text/plain; charset=utf-8\r\n` +
      `Content-Transfer-Encoding: base64\r\n` +
      `Message-ID: ${options.messageId}\r\n` +
      `\r\n` +
      `${toBase64Lines(options.text)}\r\n.`
    );
  }

  const boundary = `ultron_ms_${Date.now().toString(16)}`;
  return (
    `From: Ultron_MS <${options.from}>\r\n` +
    `To: ${toHeader}\r\n` +
    `Subject: ${subject}\r\n` +
    `MIME-Version: 1.0\r\n` +
    `Content-Type: multipart/alternative; boundary="${boundary}"\r\n` +
    `Message-ID: ${options.messageId}\r\n` +
    `\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/plain; charset=utf-8\r\n` +
    `Content-Transfer-Encoding: base64\r\n` +
    `\r\n` +
    `${toBase64Lines(options.text)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/html; charset=utf-8\r\n` +
    `Content-Transfer-Encoding: base64\r\n` +
    `\r\n` +
    `${toBase64Lines(options.html)}\r\n` +
    `--${boundary}--\r\n.`
  );
}

export async function sendSmtpEmail(
  input: SendEmailInput,
  config = readSmtpConfig(),
): Promise<{ ok: true; to: string[]; subject: string; messageId: string }> {
  const to =
    parseRecipients(input.to).length > 0
      ? parseRecipients(input.to)
      : config.to;
  const messageId = `<ultron-ms-${Date.now()}@${config.host}>`;
  const data = buildMime({
    from: config.from,
    to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    messageId,
  });

  await new Promise<void>((resolve, reject) => {
    const socket = tls.connect(
      { host: config.host, port: config.port, servername: config.host },
      () => {
        // connected
      },
    );

    let buffer = "";
    let rcptIndex = 0;
    let step:
      | "greet"
      | "ehlo"
      | "auth"
      | "mail"
      | "rcpt"
      | "data"
      | "body"
      | "quit" = "greet";

    const send = (line: string) => {
      socket.write(`${line}\r\n`);
    };

    const fail = (err: Error) => {
      socket.destroy();
      reject(err);
    };

    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      const parts = buffer.split(/\r?\n/);
      buffer = parts.pop() ?? "";
      for (const line of parts) {
        if (!/^\d{3}/.test(line)) continue;
        const code = Number(line.slice(0, 3));
        const cont = line[3] === "-";
        if (cont) continue;

        if (code >= 400) {
          fail(new Error(`SMTP error: ${line}`));
          return;
        }

        try {
          switch (step) {
            case "greet":
              step = "ehlo";
              send(`EHLO ultron-ms`);
              break;
            case "ehlo":
              step = "auth";
              send(`AUTH PLAIN ${encodeAuth(config.user, config.pass)}`);
              break;
            case "auth":
              step = "mail";
              send(`MAIL FROM:<${config.from}>`);
              break;
            case "mail":
              step = "rcpt";
              rcptIndex = 0;
              send(`RCPT TO:<${to[rcptIndex]}>`);
              break;
            case "rcpt":
              rcptIndex += 1;
              if (rcptIndex < to.length) {
                send(`RCPT TO:<${to[rcptIndex]}>`);
              } else {
                step = "data";
                send("DATA");
              }
              break;
            case "data":
              step = "body";
              socket.write(`${data}\r\n`);
              break;
            case "body":
              step = "quit";
              send("QUIT");
              break;
            case "quit":
              socket.end();
              resolve();
              break;
          }
        } catch (err) {
          fail(err instanceof Error ? err : new Error(String(err)));
        }
      }
    });

    socket.on("error", fail);
    socket.on("timeout", () => fail(new Error("SMTP timeout")));
    socket.setTimeout(45_000);
  });

  return { ok: true, to, subject: input.subject, messageId };
}
