import process from "node:process";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue, FieldPath } from "firebase-admin/firestore";
import { addAttemptToSummary } from "../leaderboard.js";

const projectId = process.argv.find((argument) => argument.startsWith("--project="))?.slice(10);
const configuredProjectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
const dryRun = process.argv.includes("--dry-run");
const confirmWrite = process.argv.includes("--confirm-write");
if (!projectId || configuredProjectId !== projectId) {
  throw new Error("Pass --project=<project-id> and set GCLOUD_PROJECT to the same project.");
}
if (!dryRun && !confirmWrite) {
  throw new Error("Run with --dry-run first, or pass --confirm-write to write aggregates.");
}

const app = getApps()[0] || initializeApp({ projectId });
if (app.options.projectId !== projectId) {
  throw new Error(`Firebase project mismatch: expected ${projectId}.`);
}

const db = getFirestore(app);
const PAGE_SIZE = 200;
let cursor = null;
let scanned = 0;
let aggregated = 0;
let pending = 0;

async function updateUserAttempts(userId, docs) {
  const summaryRef = db.collection("leaderboardEntries").doc(userId);
  return db.runTransaction(async (transaction) => {
    const [attemptSnapshots, summarySnapshot] = await Promise.all([
      Promise.all(docs.map((document) => transaction.get(document.ref))),
      transaction.get(summaryRef),
    ]);

    let summary = summarySnapshot.data() || {};
    let updatedCount = 0;
    let validCount = 0;

    attemptSnapshots.forEach((snapshot) => {
      if (!snapshot.exists || snapshot.get("leaderboardAggregated") === true) return;
      const attempt = { ...snapshot.data(), id: snapshot.id, userId };
      if (Number.isFinite(Number(attempt.score))) {
        summary = addAttemptToSummary(summary, attempt);
        validCount += 1;
      }
      transaction.update(snapshot.ref, { leaderboardAggregated: true });
      updatedCount += 1;
    });

    if (validCount > 0) {
      transaction.set(summaryRef, {
        ...summary,
        userId,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return updatedCount;
  });
}

async function backfill() {
  while (true) {
    let pageQuery = db.collectionGroup("mockAttempts")
      .orderBy(FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (cursor) pageQuery = pageQuery.startAfter(cursor);
    const page = await pageQuery.get();
    if (page.empty) break;

    const attemptsByUser = new Map();
    for (const document of page.docs) {
      if (document.get("leaderboardAggregated") !== true) pending += 1;
      const userId = document.ref.parent.parent?.id;
      if (!userId) throw new Error(`Could not resolve the owner for attempt ${document.id}.`);
      const userAttempts = attemptsByUser.get(userId) || [];
      userAttempts.push(document);
      attemptsByUser.set(userId, userAttempts);
    }

    scanned += page.size;
    if (dryRun) {
      cursor = page.docs[page.docs.length - 1];
      console.log(`Scanned ${scanned} attempts; ${pending} need aggregation.`);
      if (page.size < PAGE_SIZE) break;
      continue;
    }

    const userGroups = [...attemptsByUser];
    for (let index = 0; index < userGroups.length; index += 10) {
      const counts = await Promise.all(userGroups.slice(index, index + 10).map(
        ([userId, docs]) => updateUserAttempts(userId, docs),
      ));
      aggregated += counts.reduce((total, count) => total + count, 0);
    }
    cursor = page.docs[page.docs.length - 1];
    console.log(`Scanned ${scanned} attempts; aggregated ${aggregated}.`);
    if (page.size < PAGE_SIZE) break;
  }

  if (dryRun) {
    console.log(`Dry run complete. Scanned ${scanned}; ${pending} attempts need aggregation.`);
  } else {
    console.log(`Backfill complete. Scanned ${scanned}; newly aggregated ${aggregated}.`);
  }
}

backfill().catch((error) => {
  console.error("Leaderboard backfill failed:", error?.message || error);
  process.exitCode = 1;
});
