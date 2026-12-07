import nodemailer from 'nodemailer';
import { config } from './config.js';

const smtpReady = !!(config.smtp.host && config.smtp.user && config.smtp.pass);

const transport = smtpReady
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    })
  : null;

export const mailReady = smtpReady;

/** Test depuis l'admin : vérifie la connexion SMTP puis envoie un e-mail. */
export async function testMail(to) {
  if (!transport) throw Object.assign(new Error('SMTP non configuré : il manque SMTP_HOST, SMTP_USER ou SMTP_PASS dans Vercel (puis redéploie).'), { status: 409 });
  try {
    await transport.verify();
  } catch (err) {
    const auth = /auth|535|534|credentials|password/i.test(String(err?.message));
    throw Object.assign(new Error(auth
      ? 'Connexion refusée par le serveur mail : vérifie SMTP_USER et SMTP_PASS (pour Gmail, un mot de passe d\'application, pas ton mot de passe habituel).'
      : `Serveur mail injoignable : vérifie SMTP_HOST et SMTP_PORT (${err?.message || err}).`), { status: 502 });
  }
  await transport.sendMail({
    from: config.smtp.from,
    to,
    subject: '✅ Test : les e-mails du site fonctionnent',
    text: 'Si tu lis ceci, le site peut envoyer des e-mails (demandes, ventes, mix, liens de connexion).',
  });
}

export async function sendMail({ to, subject, html, text, replyTo }) {
  if (!transport) {
    console.log(`\n[mail non configuré] → ${to}\nSujet : ${subject}\n${text}\n`);
    return { simulated: true };
  }
  return transport.sendMail({ from: config.smtp.from, to, subject, html, text, replyTo });
}
