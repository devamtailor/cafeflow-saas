import { env } from "./env.js";
import { logger } from "./logger.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailSendResult {
  provider: "console" | "resend";
  messageId: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

export class ConsoleEmailProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<EmailSendResult> {
    const messageId = `console_${Date.now()}`;
    // Never log message body in production to avoid leaking verification/reset tokens
    logger.info(
      {
        provider: "console",
        messageId,
        to: message.to,
        subject: message.subject,
      },
      "Email dispatched via ConsoleEmailProvider"
    );
    return { provider: "console", messageId };
  }
}

export class ResendEmailProvider implements EmailProvider {
  constructor(
    private readonly apiKey: string,
    private readonly fromAddress: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.fromAddress,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });

    if (!res.ok) {
      throw new Error(`Resend API error: HTTP ${res.status}`);
    }

    const body = (await res.json()) as { id?: string };
    return { provider: "resend", messageId: body.id || `resend_${Date.now()}` };
  }
}

export function createEmailProvider(config = env): EmailProvider {
  if (config.EMAIL_DRIVER === "resend" && config.RESEND_API_KEY && config.EMAIL_FROM) {
    return new ResendEmailProvider(config.RESEND_API_KEY, config.EMAIL_FROM);
  }
  return new ConsoleEmailProvider();
}

export const emailProvider: EmailProvider = createEmailProvider();
