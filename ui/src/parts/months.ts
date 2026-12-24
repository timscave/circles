const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The months as a date writes them: `01` is January. */
export const monthOptions = MONTHS.map((name, at) => ({
  id: `${at + 1}`.padStart(2, "0"),
  name,
}));

/** What a year is typed as: four figures. */
export const yearOf = (typed: string): string => typed.replace(/\D/g, "").slice(0, 4);
