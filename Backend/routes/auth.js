// Sign in / sign out / who am I.   Mounted in server.js as /api/auth
const express = require('express');
const pool = require('../db');
const { verifyPassword, hashPassword, fail } = require('../lib/people');
const { createSession, sessionFrom, endSession } = require('../lib/session');
const audit = require('../lib/audit');

const router = express.Router();

// A real hash that matches nothing, so "unknown user" takes as long as "wrong password"
const DUMMY = hashPassword('not-a-real-password-1');

// Too many wrong passwords: 5 tries per account+device, then a 15 minute pause
const tries = new Map();
const MAX_TRIES = 5, WINDOW_MS = 15 * 60 * 1000;
// One device guessing many different usernames: 30 wrong tries in 15 minutes, then a pause for that device
const ipTries = new Map();
const MAX_IP_TRIES = 30;
function ipLocked(ip) {
  const t = ipTries.get(ip);
  if (!t) return false;
  if (Date.now() - t.first > WINDOW_MS) { ipTries.delete(ip); return false; }
  return t.n >= MAX_IP_TRIES;
}
function noteIpFail(ip) {
  const t = ipTries.get(ip);
  if (!t || Date.now() - t.first > WINDOW_MS) ipTries.set(ip, { n: 1, first: Date.now() });
  else t.n += 1;
  if (ipTries.size > 5000) for (const [k, v] of ipTries) if (Date.now() - v.first > WINDOW_MS) ipTries.delete(k);
}
function lockedFor(key) {
  const t = tries.get(key);
  if (!t) return 0;
  if (Date.now() - t.first > WINDOW_MS) { tries.delete(key); return 0; }
  return t.n >= MAX_TRIES ? Math.ceil((WINDOW_MS - (Date.now() - t.first)) / 60000) : 0;
}
function noteFail(key) {
  const t = tries.get(key);
  if (!t || Date.now() - t.first > WINDOW_MS) tries.set(key, { n: 1, first: Date.now() });
  else t.n += 1;
  if (tries.size > 5000) for (const [k, v] of tries) if (Date.now() - v.first > WINDOW_MS) tries.delete(k);
}

const ROLE_LABEL = { admin: 'Administrator', doctor: 'Doctor', nurse: 'Nurse', attendant: 'Attendant', staff: 'Staff' };
const publicUser = (u) => ({ id: u.id, kind: u.kind, name: u.name, role: u.role, role_label: ROLE_LABEL[u.role] || 'Staff', email: u.email || null });

router.post('/login', async (req, res) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) return res.status(400).json({ error: 'Enter your username or email and your password.' });
    if (username.length > 120 || password.length > 200) return res.status(400).json({ error: 'Incorrect username or password.' });

    if (ipLocked(req.ip)) return res.status(429).json({ error: 'Too many failed attempts from this device. Try again in 15 minutes.' });
    const key = `${req.ip}|${username}`;
    const wait = lockedFor(key);
    if (wait > 0) {
      // write the "blocked" line once per lock, so a flood of attempts cannot flood the audit log
      const t = tries.get(key);
      if (t && !t.logged) { t.logged = true; await audit(req, 'login_blocked', `Too many attempts for ${username}`, { name: username }); }
      return res.status(429).json({ error: `Too many failed attempts. Try again in ${wait} minute${wait === 1 ? '' : 's'}.` });
    }

    const found = await pool.query(
      `SELECT 'admin' AS kind, id, name, email, 'admin' AS role, password_hash FROM users WHERE lower(username) = $1 OR lower(email) = $1
       UNION ALL
       SELECT 'doctor', id, name, email, 'doctor', password_hash FROM doctors WHERE lower(email) = $1 AND password_hash IS NOT NULL
       UNION ALL
       SELECT 'staff', id, name, email, kind, password_hash FROM staff WHERE lower(email) = $1 AND password_hash IS NOT NULL
       LIMIT 5`, [username]);

    let account = null;
    if (found.rows.length === 0) verifyPassword(password, DUMMY);
    for (const row of found.rows) if (!account && verifyPassword(password, row.password_hash)) account = row;

    if (!account) {
      noteFail(key); noteIpFail(req.ip);
      await audit(req, 'login_failed', `Wrong username or password for ${username}`, { name: username });
      return res.status(401).json({ error: 'Incorrect username or password.' });
    }

    tries.delete(key);
    if (account.kind === 'admin') await pool.query('UPDATE users SET last_login = NOW() WHERE id = $1', [account.id]);
    await createSession(res, account);
    await audit(req, 'login', `Signed in as ${account.role}`, account);
    res.json({ user: publicUser(account) });
  } catch (err) {
    fail(res, err);
  }
});

router.get('/me', async (req, res) => {
  try {
    const user = await sessionFrom(req);
    if (!user) return res.status(401).json({ error: 'Not signed in.' });
    res.json({ user: publicUser(user) });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/logout', async (req, res) => {
  try {
    const user = await sessionFrom(req);
    await endSession(req, res);
    if (user) await audit(req, 'logout', 'Signed out', user);
    res.json({ ok: true });
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
