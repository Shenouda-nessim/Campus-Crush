// Which school an email belongs to. Shared by the browser and the server, so both always agree.
//
// A school is identified by its main .edu domain: student.school.edu, mail.cs.school.edu and school.edu are all "school.edu".
// No school needs to be listed for the app to work: any college email (.edu) is accepted and gets its own private pool.
// The list below is only for (a) display names and (b) schools that use more than one main domain, such as psu.edu and
// pennstate.edu. Add a line for a school when you want its name shown or its domains joined. Nothing here is guessed.
const SCHOOLS = [
  { id: "lehigh.edu", name: "Lehigh University", aliases: [] },
  // { id: "psu.edu", name: "Penn State", aliases: ["pennstate.edu"] },
];

// Everyone who signed up before schools existed was at this school. Their stored data keeps its original form (see scopedKey).
export const LEGACY_SCHOOL = "lehigh.edu";

export const COLLEGE_EMAIL = /^[^\s@]+@[^\s@]+\.edu$/i;
export const isCollegeEmail = (e) => COLLEGE_EMAIL.test(String(e || "").trim());

const domainOf = (email) => String(email || "").trim().toLowerCase().split("@")[1] || "";

// "lehigh.edu" for any Lehigh address, or null when this is not a college email.
export function schoolOf(email) {
  if (!isCollegeEmail(email)) return null;
  const domain = domainOf(email);
  for (const s of SCHOOLS) {
    for (const d of [s.id, ...s.aliases]) if (domain === d || domain.endsWith("." + d)) return s.id;
  }
  return domain.split(".").slice(-2).join(".");   // not listed: its own pool, named by its main domain
}

export const sameSchool = (a, b) => {
  const x = schoolOf(a);
  return !!x && x === schoolOf(b);
};

// The display name when we know it, otherwise null (callers say "your school").
export const schoolName = (schoolId) => SCHOOLS.find((s) => s.id === schoolId)?.name || null;

// Two people at different schools can share a name, and a name-only pick must never reach the wrong school. So every name
// key and name fingerprint is made per school. The original school keeps the plain key, so nothing already stored changes.
export const scopedKey = (school, key) => (school === LEGACY_SCHOOL ? key : `${school}|${key}`);
