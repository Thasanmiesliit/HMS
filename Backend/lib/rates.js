// Prices used to fill in a new bill. The person billing can still change every amount before saving.
const CONSULTATION_FEE = 3500;      // per completed appointment
const ADMISSION_PER_DAY = 12000;    // per day in a bed (a same-day stay counts as 1 day)
const LAB_PRICES = {
  'Complete Blood Count (CBC)': 1800,
  'Lipid Profile': 2800,
  'Blood Glucose Fasting': 600,
  'HbA1c': 2200,
  'Liver Function Test': 2500,
  'Kidney Function Test': 2400,
  'Thyroid Panel': 3200,
};
const labPrice = (name) => LAB_PRICES[name] ?? 2000;

module.exports = { CONSULTATION_FEE, ADMISSION_PER_DAY, labPrice };
