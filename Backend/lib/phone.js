// Sri Lankan phone numbers.  Accepts 077 123 4567, 0771234567, +94 77 123 4567, 94771234567, +94 (0) 77 123 4567
// and landlines like 011 234 5678.  Anything accepted is saved in one format:  +94 77 123 4567.
//   mobile   : 07X XXXXXXX   with X = 0,1,2,4,5,6,7,8 after the 7   (070 071 072 074 075 076 077 078)
//   landline : 0AA XXXXXXX   area code AA = 2 digits, first digit 1-6, 8 or 9 (011 Colombo, 021 Jaffna, 081 Kandy ...)
const MESSAGE = 'Enter a Sri Lankan phone number, like 077 123 4567 or +94 77 123 4567';

// returns the tidy "+94 77 123 4567" text, or null when it is not a valid number
function normalizePhone(raw) {
  if (typeof raw !== 'string') return null;
  if (!/^[0-9+()\-.\s]{7,25}$/.test(raw)) return null;
  let d = raw.replace(/[\s().-]/g, '');
  if (d.startsWith('+')) { if (!d.startsWith('+94')) return null; d = d.slice(3); }
  else if (d.startsWith('0094')) d = d.slice(4);
  else if (d.startsWith('94') && d.length === 11) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  else return null;
  if (d.startsWith('0')) d = d.slice(1);                       // "+94 (0) 77 ..." style
  if (!/^\d{9}$/.test(d)) return null;
  if (!(/^7[0124-8]\d{7}$/.test(d) || /^[1-689]\d{8}$/.test(d))) return null;
  return `+94 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
}
module.exports = { normalizePhone, PHONE_MESSAGE: MESSAGE };
