// Checks and helpers shared by the Doctors, Nurses & Staff, Attendance and Leave routes.
const { normalizePhone, PHONE_MESSAGE } = require('./phone');
const crypto = require('crypto');

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const AVATARS = ['blue', 'green', 'orange', 'purple'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const validDate = (s) => {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const parseId = (raw) => (/^\d+$/.test(String(raw)) ? Number(raw) : null);

// Fields every team member has (doctor, nurse, attendant or staff). Returns { error } or { value }.
function validateMember(body, { statuses }) {
  const b = body || {};
  const name = String(b.name ?? '').trim();
  const title = String(b.title ?? '').trim();
  const department = String(b.department ?? '').trim();
  const years = Number(b.years_experience ?? 0);
  const status = b.status ?? 'on_duty';
  const shift_start = b.shift_start ?? '09:00';
  const shift_end = b.shift_end ?? '13:00';
  const phone = b.phone == null || b.phone === '' ? null : String(b.phone).trim();
  const email = b.email == null || b.email === '' ? null : String(b.email).trim();
  const avatar = b.avatar == null || b.avatar === '' ? null : String(b.avatar);

  if (name.length < 2 || name.length > 100) return { error: 'Name must be 2–100 characters' };
  if (!title || title.length > 100) return { error: 'Position is required (max 100 characters)' };
  if (!department || department.length > 50) return { error: 'Department is required' };
  if (!Number.isInteger(years) || years < 0 || years > 60) return { error: 'Years of experience must be a whole number from 0 to 60' };
  if (!statuses.includes(status)) return { error: `Status must be one of: ${statuses.join(', ')}` };
  if (typeof shift_start !== 'string' || typeof shift_end !== 'string' || !TIME.test(shift_start) || !TIME.test(shift_end)) return { error: 'Shift times must look like 09:00' };
  if (shift_end <= shift_start) return { error: 'Shift must end after it starts' };
  const phoneOk = phone === null ? null : normalizePhone(phone);
  if (phone !== null && !phoneOk) return { error: PHONE_MESSAGE };
  if (email !== null && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))) return { error: 'Email address is not valid' };
  if (avatar !== null && !AVATARS.includes(avatar)) return { error: 'Avatar colour is not valid' };

  return { value: { name, title, department, years, status, shift_start, shift_end, phone: phoneOk, email, avatar } };
}

// Passwords are stored as scrypt hashes, never as text.
function checkPassword(pw) {
  if (typeof pw !== 'string') return 'Enter a new password';
  if (pw.length < 8) return 'Password must be at least 8 characters';
  if (pw.length > 72) return 'Password must be 72 characters or fewer';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password needs at least one letter and one number';
  return null;
}
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [scheme, saltHex, hashHex] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const fail = (res, err) => { console.error(err); res.status(500).json({ error: 'Something went wrong on the server.' }); };

module.exports = { TIME, AVATARS, validDate, parseId, validateMember, checkPassword, hashPassword, verifyPassword, fail };
