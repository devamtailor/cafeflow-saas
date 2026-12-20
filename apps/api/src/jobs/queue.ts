import { logger } from "../config/logger.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<{ delivered: boolean; provider: string }>;
}

export const sentEmailsForTest: EmailMessage[] = [];

class ConsoleEmailProvider implements EmailProvider {
  async send(message: EmailMessage) {
    sentEmailsForTest.push(message);
    logger.info({ to: message.to, subject: message.subject }, "Email queued (dev console adapter)");
    return { delivered: true, provider: "console" };
  }
}

export const emailProvider: EmailProvider = new ConsoleEmailProvider();

export interface JobPayload {
  type: string;
  data: Record<string, unknown>;
}

export async function enqueueJob(job: JobPayload): Promise<void> {
  logger.info({ jobType: job.type }, "Background job enqueued (in-process dev adapter)");
}
