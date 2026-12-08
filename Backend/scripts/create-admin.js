// Creates (or resets) the administrator account.
//   node scripts/create-admin.js <username-or-email> <password> "<Full Name>"
// Example:
//   node scripts/create-admin.js admin@hospital.com "MyStrongPass123" "Dr. Robert Chen"
require('dotenv').config();
const pool = require('../db');
const { hashPassword, checkPassword } = require('../lib/people');

(async () => {
  const [login, password, name] = process.argv.slice(2);
  if (!login || !password || !name) {
    console.log('Usage: node scripts/create-admin.js <username-or-email> <password> "<Full Name>"');
    process.exit(1);
  }
  const problem = checkPassword(password);
  if (problem) { console.log('Password problem: ' + problem); process.exit(1); }
  const isEmail = login.includes('@');
  const username = login.trim().toLowerCase();
  const email = isEmail ? username : null;
  try {
    const r = await pool.query(
      `INSERT INTO users (username, email, name, password_hash) VALUES ($1, $2, $3, $4)
       ON CONFLICT (lower(username)) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, password_hash = EXCLUDED.password_hash
       RETURNING id`, [username, email, name.trim(), hashPassword(password)]);
    console.log(`Done. Administrator "${name}" can now sign in with: ${username}`);
    console.log('(account id ' + r.rows[0].id + ')');
  } catch (err) {
    console.log('Could not create the account: ' + err.message);
    console.log('Did you run sql/auth.sql first?');
  } finally {
    await pool.end();
  }
})();
