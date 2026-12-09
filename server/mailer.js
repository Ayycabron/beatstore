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
    const msg = String(err?.message || err);
    const auth = /auth|535|534|credentials|password/i.test(msg);
    if (!auth) throw Object.assign(new Error(`Serveur mail injoignable : vérifie SMTP_HOST et SMTP_PORT (${msg}).`), { status: 502 });
    // Diagnostic sans rien révéler : adresse masquée, longueur du mot de passe
    const { user, pass, host } = config.smtp;
    const masked = user.replace(/^(.).*?(.)?@/, (_, a, b) => `${a}•••${b || ''}@`);
    const gmail = /gmail\.com$/.test(host);
    const hints = [];
    if (gmail && !/@/.test(user)) hints.push('SMTP_USER doit être l\'adresse Gmail complète (…@gmail.com)');
    if (gmail && pass.length !== 16) hints.push(`SMTP_PASS fait ${pass.length} caractères : un mot de passe d'application Google en fait 16`);
    if (/534|5\.7\.9|application-specific/i.test(msg)) hints.push('Google exige un mot de passe d\'application (ton mot de passe habituel ne marche pas)');
    else if (/535|5\.7\.8|not accepted/i.test(msg)) hints.push('Google refuse ce couple adresse / mot de passe : recrée un mot de passe d\'application pour CE compte');
    throw Object.assign(new Error(
      `Connexion refusée par le serveur mail (compte ${masked || '?'}). ` +
      (hints.length ? hints.join(' · ') + '.' : 'Vérifie SMTP_USER et SMTP_PASS.') +
      ` Détail : ${msg.split('\n')[0].slice(0, 160)}`), { status: 502 });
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
