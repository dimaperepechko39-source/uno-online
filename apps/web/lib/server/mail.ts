import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) return transporter;
  const host = process.env.SMTP_HOST;
  transporter = host
    ? nodemailer.createTransport({
        host,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
      })
    : null;
  return transporter;
}

/**
 * Sends an email through SMTP. Without SMTP settings (local development)
 * the letter is printed to the server console instead, links included.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const t = getTransporter();
  if (!t) {
    console.log(
      `\n===== EMAIL (SMTP not configured, printed instead) =====\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n========================================================\n`,
    );
    return;
  }
  await t.sendMail({ from: process.env.MAIL_FROM ?? 'UNO Online <no-reply@localhost>', ...mail });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** A simple two-language letter with one button. */
export function actionMail(to: string, kind: 'verify' | 'reset', url: string): Mail {
  const texts = {
    verify: {
      subject: 'UNO Online: підтвердіть email / confirm your email',
      uk: 'Щоб завершити реєстрацію, підтвердіть адресу:',
      en: 'To finish signing up, confirm your address:',
      button: 'Підтвердити / Confirm',
    },
    reset: {
      subject: 'UNO Online: відновлення пароля / password reset',
      uk: 'Щоб задати новий пароль, перейдіть за посиланням (діє 1 годину):',
      en: 'To set a new password, follow the link (valid for 1 hour):',
      button: 'Новий пароль / New password',
    },
  }[kind];
  const ignore = 'Якщо це були не ви, просто проігноруйте лист. / If this was not you, ignore this email.';
  const safeUrl = escapeHtml(url);
  return {
    to,
    subject: texts.subject,
    text: `${texts.uk}\n${texts.en}\n\n${url}\n\n${ignore}`,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">
<p>${texts.uk}<br>${texts.en}</p>
<p><a href="${safeUrl}" style="display:inline-block;padding:10px 18px;background:#d7262e;color:#fff;border-radius:20px;text-decoration:none;font-weight:bold">${texts.button}</a></p>
<p style="color:#666;font-size:13px">${safeUrl}</p>
<p style="color:#666;font-size:13px">${ignore}</p>
</div>`,
  };
}
