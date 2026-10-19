// Run with: npx firebase-tools emulators:exec --only firestore --project demo-lum "node --test scripts/rules.test.mjs"
import { readFileSync } from "node:fs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, getDocs, collection, writeBatch, serverTimestamp, increment, deleteDoc, updateDoc } from "firebase/firestore";

const OPEN = Date.now() - 60_000;          // picking is open
const REVEAL = Date.now() + 3_600_000;     // reveal in an hour
let env;

const as = (name, verified = true, domain = "lehigh.edu") =>
  env.authenticatedContext(name, { email: `${name}@${domain}`, email_verified: verified }).firestore();

async function seedWeek(open = OPEN, reveal = REVEAL) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "meta/week"), { id: "w1", opensAt: open, revealAt: reveal });
  });
}
async function seedUser(uid, extra = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users", uid), { name: `User ${uid}`, phone: "6105550100", email: `${uid}@lehigh.edu`, classYear: "Junior", createdAt: new Date(), ...extra });
    await setDoc(doc(db, "directory", uid), { name: `User ${uid}`, classYear: "Junior" });
  });
}
const seedPick = (from, to) =>
  env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "picks", `w1_${from}`), { week: "w1", from, to }));

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-lum", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(() => env.cleanup());

test("sign-up: creates profile + directory + counter in one batch", async () => {
  await env.clearFirestore();
  const db = as("ann");
  const b = writeBatch(db);
  b.set(doc(db, "users/ann"), { name: "Ann Lee", phone: "6105550100", email: "ann@lehigh.edu", classYear: "Junior", createdAt: serverTimestamp() });
  b.set(doc(db, "directory/ann"), { name: "Ann Lee", classYear: "Junior" });
  b.set(doc(db, "meta/stats"), { signups: 1 });
  await assertSucceeds(b.commit());
  const db2 = as("bob");
  const b2 = writeBatch(db2);
  b2.set(doc(db2, "users/bob"), { name: "Bob Ray", phone: "6105550101", email: "bob@lehigh.edu", classYear: "Senior", createdAt: serverTimestamp() });
  b2.set(doc(db2, "directory/bob"), { name: "Bob Ray", classYear: "Senior" });
  b2.update(doc(db2, "meta/stats"), { signups: increment(1) });
  await assertSucceeds(b2.commit());
  assert.equal((await getDoc(doc(env.unauthenticatedContext().firestore(), "meta/stats"))).data().signups, 2);
});

test("sign-up: non-Lehigh and unverified accounts are rejected", async () => {
  await env.clearFirestore();
  const bad = [as("eve", true, "gmail.com"), as("eve2", false)];
  for (const db of bad) {
    const uid = db === bad[0] ? "eve" : "eve2";
    await assertFails(setDoc(doc(db, "users", uid), { name: "Eve Eve", phone: "6105550100", email: `${uid}@x.com`, classYear: "Junior", createdAt: serverTimestamp() }));
  }
});

test("sign-up: cannot bump the counter without creating a profile", async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "meta/stats"), { signups: 5 }));
  await seedUser("ann");
  await assertFails(updateDoc(doc(as("ann"), "meta/stats"), { signups: 6 }));
  await assertFails(updateDoc(doc(as("zed"), "meta/stats"), { signups: 99 }));
});

test("profiles are private; directory is visible to students only", async () => {
  await env.clearFirestore();
  await seedUser("ann"); await seedUser("bob");
  await assertSucceeds(getDoc(doc(as("ann"), "users/ann")));
  await assertFails(getDoc(doc(as("ann"), "users/bob")));
  await assertFails(getDocs(collection(as("ann"), "users")));
  await assertSucceeds(getDocs(collection(as("ann"), "directory")));
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), "directory")));
  await assertFails(getDocs(collection(as("eve", true, "gmail.com"), "directory")));
});

test("picking: one pick, locked, only while open, only a real person", async () => {
  await env.clearFirestore();
  await seedWeek(); await seedUser("ann"); await seedUser("bob");
  const ann = as("ann");
  await assertSucceeds(setDoc(doc(ann, "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));
  await assertFails(setDoc(doc(ann, "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));   // second write
  await assertFails(updateDoc(doc(ann, "picks/w1_ann"), { to: "ann" }));                          // change
  await assertFails(deleteDoc(doc(ann, "picks/w1_ann")));                                          // undo
  await assertFails(setDoc(doc(as("bob"), "picks/w1_bob"), { week: "w1", from: "bob", to: "bob" })); // self
  await assertFails(setDoc(doc(as("bob"), "picks/w1_bob"), { week: "w1", from: "bob", to: "ghost" })); // not in directory
  await assertFails(setDoc(doc(as("bob"), "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" })); // as someone else
  await assertSucceeds(getDoc(doc(ann, "picks/w1_ann")));                                         // own pick readable
});

test("picking: closed before open and after reveal", async () => {
  await env.clearFirestore();
  await seedUser("ann"); await seedUser("bob");
  await seedWeek(Date.now() + 60_000, Date.now() + 120_000);
  await assertFails(setDoc(doc(as("ann"), "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));
  await seedWeek(Date.now() - 120_000, Date.now() - 60_000);
  await assertFails(setDoc(doc(as("ann"), "picks/w1_ann"), { week: "w1", from: "ann", to: "bob" }));
});

test("reveal: a pick is only readable by the target if it is mutual, and only after reveal", async () => {
  await env.clearFirestore();
  await seedWeek(Date.now() - 120_000, Date.now() - 60_000);          // already revealed
  for (const u of ["ann", "bob", "cat"]) await seedUser(u);
  await seedPick("ann", "bob"); await seedPick("bob", "ann"); await seedPick("cat", "ann");
  // ann<->bob mutual
  await assertSucceeds(getDoc(doc(as("ann"), "picks/w1_bob")));
  await assertSucceeds(getDoc(doc(as("bob"), "picks/w1_ann")));
  // cat picked ann but ann did not pick cat: ann cannot see it, nobody else can
  await assertFails(getDoc(doc(as("ann"), "picks/w1_cat")));
  await assertFails(getDoc(doc(as("bob"), "picks/w1_cat")));
  // snooping on someone else's pick
  await assertFails(getDoc(doc(as("cat"), "picks/w1_bob")));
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

test("swap: only between mutual picks, and revealed only when both have swapped", async () => {
  await env.clearFirestore();
  await seedWeek(Date.now() - 120_000, Date.now() - 60_000);
  for (const u of ["ann", "bob", "cat"]) await seedUser(u);
  await seedPick("ann", "bob"); await seedPick("bob", "ann"); await seedPick("cat", "ann");
  const swap = (db, from, w) => setDoc(doc(db, `swaps/w1_${from}`), { week: "w1", from, with: w, phone: "6105550100" });
  await assertFails(swap(as("cat"), "cat", "ann"));        // not mutual
  await assertFails(swap(as("ann"), "ann", "cat"));        // not mutual
  await assertSucceeds(swap(as("ann"), "ann", "bob"));
  await assertFails(getDoc(doc(as("bob"), "swaps/w1_ann"))); // bob hasn't swapped yet
  await assertSucceeds(swap(as("bob"), "bob", "ann"));
  await assertSucceeds(getDoc(doc(as("bob"), "swaps/w1_ann")));
  await assertSucceeds(getDoc(doc(as("ann"), "swaps/w1_bob")));
  await assertFails(getDoc(doc(as("cat"), "swaps/w1_ann")));
  await assertFails(setDoc(doc(as("ann"), "swaps/w1_ann"), { week: "w1", from: "ann", with: "bob", phone: "9999999999" })); // can't overwrite / fake number
});

test("week doc cannot be written by clients", async () => {
  await env.clearFirestore();
  await assertFails(setDoc(doc(as("ann"), "meta/week"), { id: "w9", opensAt: 0, revealAt: 0 }));
});
