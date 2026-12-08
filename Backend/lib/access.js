// Who may do what. One place, so the rules are easy to read and to change.
// Roles: admin, doctor, nurse, attendant, staff.  "READ" = may open the module, "WRITE" = may change things in it.
const ALL = ['admin', 'doctor', 'nurse', 'attendant', 'staff'];

const READ = {
  dashboard: ALL, patients: ALL, appointments: ALL, notifications: ALL, search: ALL,
  doctors: ALL, staff: ALL, attendance: ALL, leave: ALL,   // the team directory
  emr: ['admin', 'doctor', 'nurse', 'staff'],
  lab: ['admin', 'doctor', 'nurse', 'staff'],
  pharmacy: ['admin', 'doctor', 'nurse', 'staff'],
  billing: ['admin', 'staff'],
  reports: ['admin'],
  audit: ['admin'],
};

// Changing data. Anything not listed here uses the READ list.
const WRITE = {
  doctors: ['admin'], staff: ['admin'], attendance: ['admin'],
  emr: ['admin', 'doctor', 'nurse'],
  pharmacy: ['admin', 'nurse', 'staff'],
};
// Special cases: (method + first part of the path after the module)
//  - anyone who can open Leave may ask for leave (POST /leave), but only admin approves (PATCH /leave/:id/status)
const LEAVE_REVIEW = ['admin'];

function allowed(role, method, path) {
  const seg = String(path).split('?')[0].split('/')[1] || '';
  const read = READ[seg];
  if (!read || !read.includes(role)) return false;
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (seg === 'leave') return method === 'POST' || LEAVE_REVIEW.includes(role);
  return (WRITE[seg] || read).includes(role);
}

// Goes right after requireAuth. Anything not listed in READ is refused, so a forgotten module is closed, not open.
function enforce(req, res, next) {
  if (allowed(req.user.role, req.method, req.path)) return next();
  res.status(403).json({ error: 'Your role does not have access to this.' });
}
module.exports = { enforce, allowed, READ, WRITE };
