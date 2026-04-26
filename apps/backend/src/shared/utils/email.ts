import { Resend } from 'resend';
import { env, logger } from '../../config';
import { db } from '../../config/database';
import { decrypt, isEncrypted } from './encryption';

// Cache for email settings
let cachedSettings: { resend_api_key: string; sender_email: string; enabled: boolean } | null = null;
let cacheExpiry = 0;

/**
 * Get email settings from database with caching
 */
async function getEmailSettings() {
  const now = Date.now();
  
  // Return cached settings if still valid (5 minute cache)
  if (cachedSettings && cacheExpiry > now) {
    return cachedSettings;
  }

  try {
    const result = await db('settings').where({ key: 'email' }).first();
    if (result?.value) {
      cachedSettings = result.value;
      cacheExpiry = now + 5 * 60 * 1000; // 5 minutes
      return cachedSettings;
    }
  } catch (err) {
    logger.warn('Could not fetch email settings from DB, using env vars');
  }

  // Fallback to environment variables
  return {
    resend_api_key: env.RESEND_API_KEY || '',
    sender_email: env.SENDER_EMAIL || 'onboarding@resend.dev',
    enabled: !!env.RESEND_API_KEY,
  };
}

/**
 * Clear email settings cache (call after updating settings)
 */
export function clearEmailSettingsCache() {
  cachedSettings = null;
  cacheExpiry = 0;
}

/**
 * Decrypt email if it's encrypted
 */
export function decryptEmailIfNeeded(email: string | null | undefined): string {
  if (!email) return '';
  if (isEncrypted(email)) {
    try {
      return decrypt(email);
    } catch (err) {
      logger.error('Error decrypting email:', err);
      return '';
    }
  }
  return email;
}

export async function sendEmailNotification(
  recipientEmail: string,
  subject: string,
  htmlContent: string
): Promise<boolean> {
  try {
    const settings = await getEmailSettings();
    
    if (!settings.enabled || !settings.resend_api_key) {
      logger.warn(`Email not sent (disabled): ${subject} to ${recipientEmail}`);
      return false;
    }

    // Decrypt email if it's encrypted
    const decryptedEmail = decryptEmailIfNeeded(recipientEmail);
    if (!decryptedEmail) {
      logger.error(`Cannot send email - invalid recipient: ${recipientEmail}`);
      return false;
    }

    // Decrypt API key if it's encrypted
    let apiKey = settings.resend_api_key;
    if (isEncrypted(apiKey)) {
      try {
        apiKey = decrypt(apiKey);
      } catch (err) {
        logger.error('Cannot decrypt Resend API key:', err);
        return false;
      }
    }

    const resend = new Resend(apiKey);
    
    const result = await resend.emails.send({
      from: settings.sender_email,
      to: decryptedEmail,
      subject,
      html: htmlContent,
    });

    // Resend SDK returns { data, error }
    if ((result as any).error) {
      const resendErr = (result as any).error;
      logger.error(`Resend API error for ${decryptedEmail}: ${resendErr.message || JSON.stringify(resendErr)}`);
      return false;
    }

    logger.info(`Email sent to ${decryptedEmail} (id: ${(result as any).data?.id || 'unknown'})`);
    return true;
  } catch (err: any) {
    logger.error(`Email failed to ${recipientEmail}: ${err.message}`, err.statusCode ? `(HTTP ${err.statusCode})` : '');
    return false;
  }
}

/**
 * Interface for email attachments
 */
export interface EmailAttachment {
  filename: string;
  content: Buffer | string; // Buffer or base64 string
  contentType?: string;
}

/**
 * Send email with attachments (for invoices, documents, etc.)
 */
export async function sendEmailWithAttachment(
  recipientEmail: string,
  subject: string,
  htmlContent: string,
  attachments: EmailAttachment[]
): Promise<boolean> {
  try {
    const settings = await getEmailSettings();
    
    if (!settings.enabled || !settings.resend_api_key) {
      logger.warn(`Email not sent (disabled): ${subject} to ${recipientEmail}`);
      return false;
    }

    // Decrypt email if it's encrypted
    const decryptedEmail = decryptEmailIfNeeded(recipientEmail);
    if (!decryptedEmail) {
      logger.error(`Cannot send email - invalid recipient: ${recipientEmail}`);
      return false;
    }

    // Decrypt API key if it's encrypted
    let apiKey = settings.resend_api_key;
    if (isEncrypted(apiKey)) {
      try {
        apiKey = decrypt(apiKey);
      } catch (err) {
        logger.error('Cannot decrypt Resend API key:', err);
        return false;
      }
    }

    const resend = new Resend(apiKey);
    
    // Format attachments for Resend
    const formattedAttachments = attachments.map(att => {
      let content: Buffer;
      if (att.content instanceof Buffer) {
        content = att.content;
      } else if (typeof att.content === 'string') {
        content = Buffer.from(att.content, 'base64');
      } else {
        content = Buffer.from(String(att.content), 'base64');
      }
      return {
        filename: att.filename,
        content: content,
      };
    });

    const result = await resend.emails.send({
      from: settings.sender_email,
      to: decryptedEmail,
      subject,
      html: htmlContent,
      attachments: formattedAttachments,
    });

    if ((result as any).error) {
      const resendErr = (result as any).error;
      logger.error(`Resend API error (attachment) for ${decryptedEmail}: ${resendErr.message || JSON.stringify(resendErr)}`);
      return false;
    }
    
    logger.info(`Email with ${attachments.length} attachment(s) sent to ${decryptedEmail} (id: ${(result as any).data?.id || 'unknown'})`);
    return true;
  } catch (err: any) {
    logger.error(`Email with attachment failed to ${recipientEmail}: ${err.message}`, err.statusCode ? `(HTTP ${err.statusCode})` : '');
    return false;
  }
}
