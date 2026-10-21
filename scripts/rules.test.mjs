// Run with: npx firebase-tools emulators:exec --only firestore --project demo-lum "node --test --test-force-exit scripts/rules.test.mjs"
import { readFileSync } from "node:fs";
import { test, before, after } from "node:test";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, getDocs, collection, writeBatch, serverTimestamp, increment, deleteDoc, updateDoc } from "firebase/firestore";

const OPEN = Date.now() - 60_000;          // picking is open
const REVEAL = Date.now() + 3_600_000;     // reveal in an hour
let env;

const as = (name, verified = true, domain = "lehigh.edu") =>
  env.authenticatedContext(name, { email: `${name}@${domain}`, email_verified: verified }).firestore();

async function seedWeek(open = OPEN, reveal = REVEAL, locks) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const data = { id: "w1", opensAt: open, revealAt: reveal };
    if (locks !== undefined) data.locksAt = locks;
    await setDoc(doc(ctx.firestore(), "meta/week"), data);
  });
}
async function seedUser(uid) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users", uid), { name: `User ${uid}`, email: `${uid}@lehigh.edu`, classYear: "Junior", createdAt: new Date() });
    await setDoc(doc(db, "directory", uid), { name: `User ${uid}`, classYear: "Junior" });
  });
}
const seedPick = (from, to) =>
  env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "picks", `w1_${from}`), { week: "w1", from, to }));
const seedBlock = (a, b) =>
  env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "blocks", `${a}_${b}`), { blocker: a, blocked: b, createdAt: new Date() }));

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-lum", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(() => env.cleanup());

test("sign-up: creates profile + directory + counter in one batch (no phone stored)", async () => {
  await env.clearFirestore();
  const db = as("ann");
  const b = writeBatch(db);
  b.set(doc(db, "users/ann"), { name: "Ann Lee", email: "ann@lehigh.edu", classYear: "Junior", createdAt: serverTimestamp() });
  b.set(doc(db, "directory/ann"), { name: "Ann Lee", classYear: "Junior" });
  b.set(doc(db, "meta/stats"), { signups: 1 });
  await assertSucceeds(b.commit());
  const db2 = as("bob");
  const b2 = writeBatch(db2);
  b2.set(doc(db2, "users/bob"), { name: "Bob Ray", email: "bob@lehigh.edu", classYear: "Senior", createdAt: serverTimestamp() });
  b2.set(doc(db2, "directory/bob"), { name: "Bob Ray", classYear: "Senior" });
  b2.update(doc(db2, "meta/stats"), { signups: increment(1) });
  await assertSucceeds(b2.commit());
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), "meta/stats")));
});

test("sign-up: a phone field is no longer accepted on profiles", async () => {
  await env.clearFirestore();
  await assertFails(setDoc(doc(as("ann"), "users/ann"), { name: "Ann Lee", phone: "6105550100", email: "ann@lehigh.edu", classYear: "Junior", createdAt: serverTimestamp() }));
});

test("sign-up: non-Lehigh and unverified accounts are rejected", async () => {
  await env.clearFirestore();
  await assertFails(setDoc(doc(as("eve", true, "gmail.com"), "users/eve"), { name: "Eve Eve", email: "eve@gmail.com", classYear: "Junior", createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as("eve2", false), "users/eve2"), { name: "Eve Two", email: "eve2@lehigh.edu", classYear: "Junior", createdAt: serverTimestamp() }));
});

test("sign-up: cannot bump the counter without creating a profile", async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "meta/stats"), { signups: 5 }));
  await seedUser("ann");
  await assertFails(updateDoc(doc(as("ann"), "meta/stats"), { signups: 6 }));
  await assertFails(updateDoc(doc(as("zed"), "meta/stats"), { signups: 99 }));
});

test("profiles are private and can't be deleted by the client (no rename-and-rejoin trick)", async () => {
  await env.clearFirestore();
  await seedUser("ann"); await seedUser("bob");
  await assertSucceeds(getDoc(doc(as("ann"), "users/ann")));
  await assertFails(getDoc(doc(as("ann"), "users/bob")));
  await assertFails(getDocs(collection(as("ann"), "users")));
  await assertFails(deleteDoc(doc(as("ann"), "users/ann")));
});

test("directory: you can fetch one entry by id, but nobody can list or download it", async () => {
  await env.clearFirestore();
  await seedUser("ann"); await seedUser("bob");
  await assertSucceeds(getDoc(doc(as("ann"), "directory/bob")));
  await assertFails(getDocs(collection(as("ann"), "directory")));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "directory/bob")));
  await assertFails(getDoc(doc(as("eve", true, "gmail.com"), "directory/bob")));
});

test("server-only collections are closed to clients", async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "waiting/x"), { a: 1 }));
  for (const p of ["waiting/x", "emailIndex/x", "authCodes/x", "limits/x"]) {
    await assertFails(getDoc(doc(as("ann"), p)));
    await assertFails(setDoc(doc(as("ann"), p), { a: 1 }));
  }
});

test("picking: one pick, changeable until the lock, never for yourself or a non-member", async () => {
  await env.clearFirestore();
  await seedWeek(OPEN, REVEAL, Date.now() + 1_800_000); // locks in 30 min
  await seedUser("ann"); await seedUser("bob"); await seedUser("cat");
  const ann = as("ann");
  await assertSucceeds(setDoc(doc(ann, "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));
  await assertSucceeds(setDoc(doc(ann, "picks/w1_ann"), { week: "w1", from: "ann", to: "cat" })); // change before lock
  await assertFails(deleteDoc(doc(ann, "picks/w1_ann")));
  await assertFails(setDoc(doc(as("bob"), "picks/w1_bob"), { week: "w1", from: "bob", to: "bob" }));
  await assertFails(setDoc(doc(as("bob"), "picks/w1_bob"), { week: "w1", from: "bob", to: "ghost" }));
  await assertFails(setDoc(doc(as("bob"), "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));
  await assertSucceeds(getDoc(doc(ann, "picks/w1_ann")));
});

test("picking: locked after locksAt, and closed before opening / after the reveal", async () => {
  await env.clearFirestore();
  await seedUser("ann"); await seedUser("bob");
  await seedWeek(OPEN, REVEAL, Date.now() - 1_000);   // already locked
  await assertFails(setDoc(doc(as("ann"), "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));
  await seedWeek(Date.now() + 60_000, Date.now() + 120_000);
  await assertFails(setDoc(doc(as("ann"), "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));
  await seedWeek(Date.now() - 120_000, Date.now() - 60_000);
  await assertFails(setDoc(doc(as("ann"), "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));
});

test("reveal: a pick is only readable by the target if it is mutual, after the reveal, and not blocked", async () => {
  await env.clearFirestore();
  await seedWeek(Date.now() - 120_000, Date.now() - 60_000);
  for (const u of ["ann", "bob", "cat", "dan", "eve"]) await seedUser(u);
  await seedPick("ann", "bob"); await seedPick("bob", "ann"); await seedPick("cat", "ann");
  await seedPick("dan", "eve"); await seedPick("eve", "dan");   // a mutual pair...
  await seedBlock("eve", "dan");                                 // ...where one blocked the other
  await assertSucceeds(getDoc(doc(as("ann"), "picks/w1_bob")));
  await assertSucceeds(getDoc(doc(as("bob"), "picks/w1_ann")));
  await assertFails(getDoc(doc(as("ann"), "picks/w1_cat")));      // not mutual
  await assertFails(getDoc(doc(as("cat"), "picks/w1_bob")));      // snooping
  await assertFails(getDoc(doc(as("dan"), "picks/w1_eve")));      // blocked: silently no match
  await assertFails(getDoc(doc(as("eve"), "picks/w1_dan")));
  await assertFails(getDocs(collection(as("ann"), "picks")));
});

test("reveal: nothing is readable before the reveal time", async () => {
  await env.clearFirestore();
  await seedWeek();
  for (const u of ["ann", "bob"]) await seedUser(u);
  await seedPick("ann", "bob"); await seedPick("bob", "ann");
  await assertFails(getDoc(doc(as("ann"), "picks/w1_bob")));
  await assertSucceeds(getDoc(doc(as("ann"), "picks/w1_ann")));
});

test("swap: only between mutual picks, phone entered at swap time, revealed only when both swapped", async () => {
  await env.clearFirestore();
  await seedWeek(Date.now() - 120_000, Date.now() - 60_000);
  for (const u of ["ann", "bob", "cat"]) await seedUser(u);
  await seedPick("ann", "bob"); await seedPick("bob", "ann"); await seedPick("cat", "ann");
  const swap = (db, from, w, phone = "6105550100") =>
    setDoc(doc(db, `swaps/w1_${from}`), { week: "w1", from, with: w, phone, createdAt: serverTimestamp() });
  await assertFails(swap(as("cat"), "cat", "ann"));
  await assertFails(swap(as("ann"), "ann", "cat"));
  await assertFails(swap(as("ann"), "ann", "bob", "12"));          // bad number
  await assertSucceeds(swap(as("ann"), "ann", "bob"));
  await assertFails(getDoc(doc(as("bob"), "swaps/w1_ann")));
  await assertSucceeds(swap(as("bob"), "bob", "ann", "4845550111"));
  await assertSucceeds(getDoc(doc(as("bob"), "swaps/w1_ann")));
  await assertSucceeds(getDoc(doc(as("ann"), "swaps/w1_bob")));
  await assertFails(getDoc(doc(as("cat"), "swaps/w1_ann")));
});

test("swap: blocking ends it", async () => {
  await env.clearFirestore();
  await seedWeek(Date.now() - 120_000, Date.now() - 60_000);
  for (const u of ["ann", "bob"]) await seedUser(u);
  await seedPick("ann", "bob"); await seedPick("bob", "ann");
  await seedBlock("bob", "ann");
  await assertFails(setDoc(doc(as("ann"), "swaps/w1_ann"), { week: "w1", from: "ann", with: "bob", phone: "6105550100", createdAt: serverTimestamp() }));
});

test("blocks and reports are write-only and tied to the writer", async () => {
  await env.clearFirestore();
  await seedUser("ann"); await seedUser("bob");
  const ann = as("ann");
  await assertSucceeds(setDoc(doc(ann, "blocks/ann_bob"), { blocker: "ann", blocked: "bob", createdAt: serverTimestamp() }));
  await assertFails(getDoc(doc(ann, "blocks/ann_bob")));
  await assertFails(getDoc(doc(as("bob"), "blocks/ann_bob")));
  await assertFails(setDoc(doc(as("bob"), "blocks/ann_bob"), { blocker: "ann", blocked: "bob", createdAt: serverTimestamp() })); // as someone else
  await assertFails(setDoc(doc(ann, "blocks/ann_ann"), { blocker: "ann", blocked: "ann", createdAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(ann, "reports/r1"), { reporter: "ann", target: "bob", reason: "Fake account", createdAt: serverTimestamp() }));
  await assertFails(getDoc(doc(ann, "reports/r1")));
  await assertFails(setDoc(doc(ann, "reports/r2"), { reporter: "bob", target: "ann", reason: "x", createdAt: serverTimestamp() }));
});

test("standing pick (carry-over) is private to its owner", async () => {
  await env.clearFirestore();
  await assertSucceeds(setDoc(doc(as("ann"), "standing/ann"), { to: "bob" }));
  await assertSucceeds(getDoc(doc(as("ann"), "standing/ann")));
  await assertFails(getDoc(doc(as("bob"), "standing/ann")));
  await assertFails(setDoc(doc(as("bob"), "standing/ann"), { to: "bob" }));
});

test("week doc cannot be written by clients", async () => {
  await env.clearFirestore();
  await assertFails(setDoc(doc(as("ann"), "meta/week"), { id: "w9", opensAt: 0, revealAt: 0 }));
});
