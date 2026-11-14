// Run with: npx firebase-tools emulators:exec --only firestore --project demo-lum "node --test --test-force-exit scripts/rules.test.mjs"
import { readFileSync } from "node:fs";
import { test, before, after } from "node:test";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, getDocs, collection, deleteDoc, updateDoc, query, where } from "firebase/firestore";

let env;
const as = (name, verified = true, domain = "lehigh.edu") =>
  env.authenticatedContext(name, { email: `${name}@${domain}`, email_verified: verified }).firestore();
const seed = (path, data) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), path), data));

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-lum", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(() => env.cleanup());

test("a student can read only their own profile", async () => {
  await env.clearFirestore();
  await seed("users/ann", { name: "Ann Lee", email: "ann@lehigh.edu", phone: "6105550100" });
  await seed("users/bob", { name: "Bob Ray", email: "bob@lehigh.edu", phone: "6105550101" });
  await assertSucceeds(getDoc(doc(as("ann"), "users/ann")));
  await assertFails(getDoc(doc(as("ann"), "users/bob")));
  await assertFails(getDocs(collection(as("ann"), "users")));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "users/ann")));
  await assertFails(getDoc(doc(as("ann", false), "users/ann")));                    // unverified email
  await assertFails(getDoc(doc(as("ann", true, "gmail.com"), "users/ann")));         // not a college email
  await assertFails(getDoc(doc(as("ann", true, "school.edu.evil.com"), "users/ann"))); // only a real .edu address counts
  await seed("users/kim", { name: "Kim Park", email: "kim@stanford.edu" });
  await assertSucceeds(getDoc(doc(as("kim", true, "stanford.edu"), "users/kim")));    // any college can read its own profile
  await assertSucceeds(getDoc(doc(as("kim", true, "student.stanford.edu"), "users/kim")));
  await assertFails(getDoc(doc(as("ann", true, "stanford.edu"), "users/bob")));        // still only your own
});

test("the browser can never write profiles, crushes, matches or anything else", async () => {
  await env.clearFirestore();
  const ann = as("ann");
  await assertFails(setDoc(doc(ann, "users/ann"), { name: "Ann Lee", email: "ann@lehigh.edu", phone: "6105550100" }));
  await seed("users/ann", { name: "Ann Lee", email: "ann@lehigh.edu", phone: "6105550100" });
  await assertFails(updateDoc(doc(ann, "users/ann"), { name: "Someone Else" }));
  await assertFails(deleteDoc(doc(ann, "users/ann")));
  for (const p of ["crushes/ann", "matches/m1", "directory/ann", "invites/ABCD2345", "emailIndex/x", "suppress/x", "contacted/x", "limits/x", "blocks/ann_bob", "reports/r1", "authCodes/x", "meta/week"]) {
    await assertFails(setDoc(doc(ann, p), { a: 1 }));
    await assertFails(getDoc(doc(ann, p)));
  }
});

test("the directory and matches can't be listed or queried", async () => {
  await env.clearFirestore();
  await seed("directory/bob", { name: "Bob Ray", nameKey: "bob ray" });
  await seed("matches/m1", { members: ["ann", "bob"], names: {} });
  await assertFails(getDocs(collection(as("ann"), "directory")));
  await assertFails(getDocs(query(collection(as("ann"), "matches"), where("members", "array-contains", "ann"))));
});

test("the member counter is public but read-only", async () => {
  await env.clearFirestore();
  await seed("meta/stats", { signups: 5 });
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), "meta/stats")));
  await assertFails(setDoc(doc(as("ann"), "meta/stats"), { signups: 999 }));
  await assertFails(updateDoc(doc(as("ann"), "meta/stats"), { signups: 999 }));
});
