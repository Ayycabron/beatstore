// Comptes clients sans mot de passe : lien de connexion par e-mail, jeton signé (HMAC) gardé dans le navigateur.
// Le compte garde les prods favorites (à réécouter sur le site, jamais téléchargeables) et retrouve les achats.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';

const LOGIN_TTL = 30 * 60_000;
const SESSION_TTL = 180 * 86400_000;

const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (data) => createHmac('sha256', config.authSecret).update(data).digest('base64url');

export const authReady = () => !!config.authSecret;

function make(kind, email, ttl) {
  const body = b64(JSON.stringify({ k: kind, e: email, x: Date.now() + ttl }));
  return `${body}.${sign(body)}`;
}

function check(kind, token) {
  if (!authReady()) return null;
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p.k === kind && p.x > Date.now() && p.e ? p.e : null;
  } catch {
    return null;
  }
}

export const loginToken = (email) => make('login', email, LOGIN_TTL);
export const sessionToken = (email) => make('session', email, SESSION_TTL);
export const emailFromLogin = (t) => check('login', t);

/** Middleware : req.userEmail si le jeton de session est valide, sinon 401. */
export function requireUser(req, res, next) {
  const email = check('session', (req.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!email) return res.status(401).json({ error: 'Connecte-toi pour continuer.' });
  req.userEmail = email;
  next();
}
