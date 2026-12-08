// The tests the laboratory can run, and the values each one reports.
// `hint` is the example shown in the empty box when a result is typed in.
const TESTS = [
  { name: 'Complete Blood Count (CBC)', params: [
    { name: 'White blood cells', unit: 'K/µL', hint: '7.2' }, { name: 'Red blood cells', unit: 'M/µL', hint: '4.8' },
    { name: 'Hemoglobin', unit: 'g/dL', hint: '13.9' }, { name: 'Platelets', unit: 'K/µL', hint: '250' } ] },
  { name: 'Lipid Profile', params: [
    { name: 'Total cholesterol', unit: 'mg/dL', hint: '180' }, { name: 'LDL', unit: 'mg/dL', hint: '100' },
    { name: 'HDL', unit: 'mg/dL', hint: '55' }, { name: 'Triglycerides', unit: 'mg/dL', hint: '140' } ] },
  { name: 'Blood Glucose Fasting', params: [{ name: 'Fasting glucose', unit: 'mg/dL', hint: '92' }] },
  { name: 'HbA1c', params: [{ name: 'HbA1c', unit: '%', hint: '5.4' }] },
  { name: 'Liver Function Test', params: [
    { name: 'ALT', unit: 'U/L', hint: '25' }, { name: 'AST', unit: 'U/L', hint: '22' },
    { name: 'ALP', unit: 'U/L', hint: '80' }, { name: 'Total bilirubin', unit: 'mg/dL', hint: '0.8' } ] },
  { name: 'Kidney Function Test', params: [
    { name: 'Creatinine', unit: 'mg/dL', hint: '0.9' }, { name: 'Urea', unit: 'mg/dL', hint: '28' }, { name: 'eGFR', unit: 'mL/min', hint: '95' } ] },
  { name: 'Thyroid Panel', params: [{ name: 'TSH', unit: 'mIU/L', hint: '2.1' }, { name: 'Free T4', unit: 'ng/dL', hint: '1.2' }] },
];
const SAMPLE_TYPES = ['Blood', 'Urine', 'Stool', 'Swab', 'Other'];

module.exports = { TESTS, SAMPLE_TYPES, findTest: (name) => TESTS.find((t) => t.name === name) };
