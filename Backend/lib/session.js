// Sessions: a random token in an httpOnly cookie. The database keeps only a SHA-256 hash of it,
// so even someone who can read the database cannot copy a live session.
const crypto = require('crypto');
const pool = require('../db');

const COOKIE = 'hms_session';
const HOURS = 8;
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

const cookieAttrs = () => `Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;

async function createSession(res, account) {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('DELETE FROM sessions WHERE expires_at < NOW()');
  await pool.query(
    `INSERT INTO sessions (token_hash, account_kind, account_id, name, role, email, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW() + ($7 || ' hours')::interval)`,
    [hash(token), account.kind, account.id, account.name, account.role, account.email || null, String(HOURS)]
  );
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Max-Age=${HOURS * 3600}; ${cookieAttrs()}`);
}

async function sessionFrom(req) {
  const token = readCookie(req, COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const r = await pool.query('SELECT account_kind, account_id, name, role, email FROM sessions WHERE token_hash = $1 AND expires_at > NOW()', [hash(token)]);
  const s = r.rows[0];
  return s ? { kind: s.account_kind, id: s.account_id, name: s.name, role: s.role, email: s.email } : null;
}

async function endSession(req, res) {
  const token = readCookie(req, COOKIE);
  if (token && /^[0-9a-f]{64}$/.test(token)) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)]);
  res.setHeader('Set-Cookie', `${COOKIE}=; Max-Age=0; ${cookieAttrs()}`);
}

// Put this in front of every route that needs a signed-in user
async function requireAuth(req, res, next) {
  try {
    const user = await sessionFrom(req);
    if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
    req.user = user;
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  }
}

module.exports = { createSession, sessionFrom, endSession, requireAuth };
