import { sendSmtpEmail } from "../bot/lib/smtp.ts";

const result = await sendSmtpEmail({
  subject: "Ultron_MS SMTP test",
  text: "Ultron_MS test: weekly email path works. You can ignore this message.",
});
console.log(JSON.stringify(result, null, 2));
