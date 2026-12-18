import nodemailer, { type Transporter } from 'nodemailer';
import { getSecrets, settingsVersion } from './settings';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

let transporter: { version: number; t: Transporter | null; from: string } | undefined;

/** SMTP from the admin panel (or environment); rebuilt when settings change. */
async function getTransporter(): Promise<{ t: Transporter | null; from: string }> {
  const version = settingsVersion();
  if (transporter && transporter.version === version) return transporter;
  const s = await getSecrets();
  const t = s.smtpHost
    ? nodemailer.createTransport({
        host: s.smtpHost,
        port: Number(s.smtpPort || 587),
        secure: s.smtpSecure === 'true',
        auth: s.smtpUser ? { user: s.smtpUser, pass: s.smtpPassword } : undefined,
      })
    : null;
  transporter = { version, t, from: s.mailFrom || 'UNO Online <no-reply@localhost>' };
  return transporter;
}

/** True when real emails are sent (otherwise they are printed in the console). */
export async function smtpConfigured(): Promise<boolean> {
  return Boolean((await getSecrets()).smtpHost);
}

/**
 * Sends an email through SMTP. Without SMTP settings (local development)
 * the letter is printed to the server console instead, links included.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const { t, from } = await getTransporter();
  if (!t) {
    console.log(
      `\n===== EMAIL (SMTP not configured, printed instead) =====\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n========================================================\n`,
    );
    return;
  }
  await t.sendMail({ from, ...mail });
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
