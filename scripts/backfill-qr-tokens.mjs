// Gives every approved member who has no card QR token yet a new random token.
// Safe to run more than once: members who already have a token are left alone.
//
//   Dry run (shows the count, changes nothing):  node --env-file=.env.local scripts/backfill-qr-tokens.mjs
//   Write the tokens:                             node --env-file=.env.local scripts/backfill-qr-tokens.mjs --write
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set (run with --env-file=.env.local).");
  process.exit(1);
}
const write = process.argv.includes("--write");

try {
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB || "coopsoc", serverSelectionTimeoutMS: 10000 });
  const apps = mongoose.connection.db.collection("applications");
  const missing = await apps
    .find({ status: "approved", qrToken: { $exists: false } }, { projection: { membershipNo: 1, name: 1 } })
    .toArray();

  console.log(`${missing.length} approved member(s) without a QR token.`);
  if (!write) {
    for (const a of missing.slice(0, 20)) console.log(`  ${a.membershipNo ?? "(no number)"}  ${a.name}`);
    if (missing.length) console.log("Dry run. Add --write to create the tokens.");
  } else {
    let done = 0;
    for (const a of missing) {
      // The filter repeats `qrToken: { $exists: false }` so a token given meanwhile is never replaced.
      const r = await apps.updateOne(
        { _id: a._id, qrToken: { $exists: false } },
        { $set: { qrToken: randomBytes(16).toString("base64url"), qrIssuedAt: new Date() } },
      );
      done += r.modifiedCount;
    }
    console.log(`Created ${done} token(s).`);
  }
} finally {
  await mongoose.disconnect();
}
