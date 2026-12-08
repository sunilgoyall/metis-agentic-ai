export type MailProviderKind = "resend" | "smtp" | "none";

export interface MailConfigStatus {
  configured: boolean;
  provider: MailProviderKind;
}

export function getMailConfigStatus(): MailConfigStatus {
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (resendKey) {
    return { configured: true, provider: "resend" };
  }
  const smtpHost = (process.env.SMTP_HOST || "").trim();
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();
  if (smtpHost && smtpUser && smtpPass) {
    return { configured: true, provider: "smtp" };
  }
  return { configured: false, provider: "none" };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendLoginOtpEmail(params: {
  to: string;
  code: string;
  expiresMinutes: number;
}): Promise<{ provider: MailProviderKind }> {
  const status = getMailConfigStatus();
  if (!status.configured) {
    throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  }

  const safeCode = escapeHtml(params.code);
  const subject = `Your Metis verification code: ${params.code}`;
  const textBody = [
    `Your Metis one-time sign-in code is: ${params.code}`,
    "",
    `This code expires in ${params.expiresMinutes} minutes.`,
    "If you did not request this code, you can safely ignore this email.",
  ].join("\n");

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 600;">Sign in to Metis</h2>
      <p style="margin: 0 0 20px; font-size: 14px; color: #475569; line-height: 1.5;">
        Enter the 6-digit verification code below to finish signing in. This code expires in ${params.expiresMinutes} minutes.
      </p>
      <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; text-align: center; letter-spacing: 8px; font-size: 28px; font-weight: 700; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #1d4ed8;">
        ${safeCode}
      </div>
      <p style="margin: 20px 0 0; font-size: 12px; color: #64748b;">
        If you did not request this verification code, you can safely ignore this email.
      </p>
    </div>
  `;

  if (status.provider === "resend") {
    const apiKey = (process.env.RESEND_API_KEY || "").trim();
    const from =
      (process.env.EMAIL_FROM || "").trim() || "Metis <onboarding@resend.dev>";

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let safeMessage = "Email provider rejected the verification email.";
      try {
        const parsed = JSON.parse(errText) as { message?: string };
        if (parsed?.message && typeof parsed.message === "string") {
          safeMessage = parsed.message.slice(0, 240);
        }
      } catch {
        // Ignore non-JSON provider error bodies
      }
      console.error("Resend OTP delivery failed:", res.status, safeMessage);
      const err = new Error("EMAIL_DELIVERY_FAILED") as Error & {
        publicDetail?: string;
      };
      err.publicDetail = safeMessage;
      throw err;
    }

    return { provider: "resend" };
  }

  // SMTP delivery via nodemailer (supports Gmail App Password, Outlook, Brevo, SendGrid, etc.)
  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || "587") || 587;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  const rawPass = (process.env.SMTP_PASS || "").trim();
  // Gmail App Passwords are often copied with spaces (e.g. "abcd efgh ijkl mnop")
  const pass = host.toLowerCase().includes("gmail")
    ? rawPass.replace(/\s+/g, "")
    : rawPass;
  const from = (process.env.EMAIL_FROM || "").trim() || `Metis <${user}>`;

  try {
    const { default: nodemailer } = await import("nodemailer");
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to: params.to,
      subject,
      text: textBody,
      html: htmlBody,
    });

    return { provider: "smtp" };
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code || "")
        : "";
    console.error("SMTP OTP delivery failed:", code || "smtp_error");
    const err = new Error("EMAIL_DELIVERY_FAILED", { cause: error }) as Error & {
      publicDetail?: string;
    };
    if (code === "EAUTH") {
      err.publicDetail =
        "SMTP authentication failed. Check SMTP_USER and SMTP_PASS (use a 16-character App Password for Gmail).";
    } else if (code === "ECONNECTION" || code === "ETIMEDOUT" || code === "ESOCKET") {
      err.publicDetail =
        "Could not connect to the SMTP server. Check SMTP_HOST and SMTP_PORT (465 for SSL or 587 for STARTTLS).";
    }
    throw err;
  }
}
