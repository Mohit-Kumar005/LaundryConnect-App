/**
 * Server-only app email helper. Renders a registered React Email template and
 * sends it through Lovable's managed email API. Never import this from client
 * components — call it from server functions / server routes only.
 */
import { render } from "@react-email/render";
import { sendLovableEmail, EmailAPIError } from "@lovable.dev/email-js";
import { createElement } from "react";
import { TEMPLATES } from "./registry";

export const SITE_NAME = "LaundryConnect";
// The verified sender domain for this project. Sending is skipped (not an
// error) until an email domain is connected in Cloud -> Emails.
export const SENDER_DOMAIN = process.env["LOVABLE_EMAIL_SENDER_DOMAIN"] ?? "";
export const FROM_DOMAIN = SENDER_DOMAIN;

export type SendResult =
  | { sent: true }
  | { sent: false; reason: string };

export async function sendTemplateEmail(
  templateName: string,
  to: string,
  options: { templateData?: Record<string, unknown>; idempotencyKey?: string } = {},
): Promise<SendResult> {
  const template = TEMPLATES[templateName];
  if (!template) throw new Error(`Unknown email template: ${templateName}`);
  if (!SENDER_DOMAIN) return { sent: false, reason: "no_sender_domain" };

  const data = options.templateData ?? {};
  const subject =
    typeof template.subject === "function" ? template.subject(data) : template.subject;
  const html = await render(createElement(template.component, data));
  const text = await render(createElement(template.component, data), { plainText: true });

  try {
    await sendLovableEmail(
      {
        to,
        from: { name: SITE_NAME, address: `noreply@${FROM_DOMAIN}` },
        sender_domain: SENDER_DOMAIN,
        subject,
        html,
        text,
        ...(options.idempotencyKey ? { idempotency_key: options.idempotencyKey } : {}),
      },
      {
        apiKey: process.env["LOVABLE_API_KEY"]!,
        ...(options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : {}),
      },
    );
    return { sent: true };
  } catch (err) {
    if (err instanceof EmailAPIError) {
      const code = (err as { code?: string }).code ?? "send_failed";
      return { sent: false, reason: code };
    }
    throw err;
  }
}
