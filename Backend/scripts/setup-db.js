// Builds every table in the database named by DATABASE_URL, in the right order.
//   node scripts/setup-db.js          -> tables only
//   node scripts/setup-db.js --demo   -> tables + demo data (run once)
// Works on a hosted database (Neon, Supabase...) with no psql needed.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../db');

const TABLES = ['00-base', 'patients', 'doctors', 'appointments', 'emr', 'pharmacy', 'billing', 'team', 'reports', 'auth', 'profile', 'audit'];
const DEMO = ['patients-demo', 'appointments-demo', 'emr-demo', 'pharmacy-demo', 'billing-demo', 'team-demo', 'reports-demo', 'dashboard-demo', 'audit-demo'];

(async () => {
  const files = process.argv.includes('--demo') ? [...TABLES, ...DEMO] : TABLES;
  try {
    for (const f of files) {
      const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', f + '.sql'), 'utf8');
      await pool.query(sql);
      console.log('ok  ' + f + '.sql');
    }
    console.log('Done.');
  } catch (err) {
    console.log('FAILED: ' + err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
