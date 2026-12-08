const express = require('express');
const cors = require('cors');
const pool = require('./db');

const { requireAuth } = require('./lib/session');

const app = express();
app.disable('x-powered-by');
// On a host like Render the app sits behind one proxy; trusting it makes req.ip the visitor's real address
app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);

// Only our own React app may call this server, and it may send its sign-in cookie
const ORIGINS = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173').split(',').map((o) => o.trim());
// A website that is not on the list gets no CORS headers at all, so the browser refuses to let it read anything
// When the site is hosted as ONE service (Express also serves the React files) the browser sends our own address as Origin; that is always allowed
const sameSite = (req) => { try { return !!req.headers.origin && new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };
app.use((req, res, next) => cors({ origin: (origin, cb) => cb(null, !origin || ORIGINS.includes(origin) || sameSite(req)), credentials: true })(req, res, next));
app.use(express.json({ limit: '100kb' }));  // lets the server read JSON sent to it

// Safe-by-default headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store'); // API answers are never cached
  next();
});

// Changing data from another website is refused (a second wall behind the SameSite cookie)
app.use((req, res, next) => {
  const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (unsafe && req.headers.origin && !ORIGINS.includes(req.headers.origin) && !sameSite(req)) return res.status(403).json({ error: 'Request blocked.' });
  next();
});

// Test route: checks the database connection
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ ok: true, time: result.rows[0].now });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: 'The database is not reachable. See the backend terminal for details.' });
  }
});

// Sign in / out. Everything below this block needs a signed-in user.
app.use('/api/auth', require('./routes/auth'));
app.use('/api', requireAuth);
app.use('/api', require('./lib/access').enforce);
app.use('/api', require('./lib/activity'));

// Patients module (list, add, edit, admit, discharge, history, documents)
app.use('/api/patients', require('./routes/patients'));

// Doctors module
app.use('/api/doctors', require('./routes/doctors'));

// Appointments module (booking, calendar, doctor schedule, status changes)
app.use('/api/appointments', require('./routes/appointments'));

// Nurses & staff, attendance and leave (the other tabs on the Doctors & Staff page)
app.use('/api/staff', require('./routes/staff'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/leave', require('./routes/leave'));

// EMR (medical records) and laboratory tests
app.use('/api/emr', require('./routes/emr'));
app.use('/api/lab', require('./routes/lab'));
app.use('/api/pharmacy', require('./routes/pharmacy'));
app.use('/api/billing', require('./routes/billing'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/search', require('./routes/search'));
app.use('/api/audit', require('./routes/audit'));

// Hosting: if the React app has been built (Frontend/dist), this same server shows it.
// Then the site and the API share one address, so the sign-in cookie works with no extra setup.
const path = require('path');
const fs = require('fs');
const DIST = path.join(__dirname, '..', 'Frontend', 'dist');
if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  // any page address (/patients, /billing ...) gets the React app; React Router then shows the right page
  app.get(/^\/(?!api(\/|$)).*/, (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(path.join(DIST, 'index.html')); });
}

// Unknown addresses answer in JSON too (no framework error page)
app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Any error we did not handle above comes out as JSON, not an HTML page
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Bad request' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That request is too large.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 5000; // hosts tell us which port to use
app.listen(PORT, () => console.log(`Backend running on http://localhost:${PORT}`));
