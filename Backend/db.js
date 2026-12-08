require('dotenv').config();
const { Pool } = require('pg');

// Hosted databases (Neon, Supabase, Render) require an encrypted connection. Their address contains "sslmode=require" or a non-local host.
const url = process.env.DATABASE_URL || '';
const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/.test(url);
const pool = new Pool({ connectionString: url, ssl: isLocal ? false : { rejectUnauthorized: false } });

module.exports = pool;
