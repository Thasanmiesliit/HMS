// How many beds each ward has. The Dashboard's "Bed occupancy" card divides the patients
// currently admitted in a ward by these numbers. Change a number here and the Dashboard follows.
// A ward that is not listed (for example "Dermatology") gets DEFAULT_BEDS.
const WARD_BEDS = {
  ICU: 10,
  Emergency: 20,
  Cardiology: 25,
  Neurology: 20,
  Pediatrics: 20,
  Maternity: 15,
};
const DEFAULT_BEDS = 20;
module.exports = { WARD_BEDS, DEFAULT_BEDS };
