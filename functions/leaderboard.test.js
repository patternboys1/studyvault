import test from "node:test";
import assert from "node:assert/strict";
import { addAttemptToSummary } from "./leaderboard.js";

const attempt = (id, fields = {}) => ({
  id,
  subjectId: "math",
  subjectName: "Mathematics",
  score: 75,
  answeredCount: 8,
  totalQuestions: 10,
  completedAt: new Date("2025-03-01T10:00:00.000Z"),
  ...fields,
});

test("aggregates totals and subject averages across attempts", () => {
  const first = addAttemptToSummary({}, attempt("first"));
  const summary = addAttemptToSummary(first, attempt("second", {
    score: 85,
    answeredCount: 9,
    totalQuestions: 12,
    completedAt: new Date("2025-03-02T10:00:00.000Z"),
  }));

  assert.equal(summary.attemptCount, 2);
  assert.equal(summary.averageScore, 80);
  assert.equal(summary.totalQuestions, 22);
  assert.equal(summary.answeredCount, 17);
  const math = summary.subjectStats["subject:math"];
  assert.equal(math.attemptCount, 2);
  assert.equal(Math.round(math.totalScore / math.attemptCount), 80);
  assert.deepEqual(math.recentScores.map((item) => item.id), ["second", "first"]);
  assert.deepEqual(summary.monthlyStats["2025-03"].subjectStats["subject:math"].recentScores.map((item) => item.id), ["second", "first"]);
});

test("keeps recent attempts and distinct activity dates bounded", () => {
  let summary = {};
  for (let index = 0; index < 60; index += 1) {
    summary = addAttemptToSummary(summary, attempt(`attempt-${index}`, {
      completedAt: new Date(Date.UTC(2025, 0, index + 1)),
    }));
  }

  assert.equal(summary.recentAttempts.length, 50);
  assert.equal(summary.recentAttempts[0].id, "attempt-59");
  assert.equal(summary.recentDays.length, 7);
  assert.equal(summary.monthlyStats["2025-01"].attemptCount, 31);
  assert.equal(summary.monthlyStats["2025-02"].attemptCount, 28);
});

test("ignores attempts without a finite score", () => {
  const summary = addAttemptToSummary({}, attempt("invalid", { score: "not-a-score" }));
  assert.equal(summary.attemptCount, undefined);
});
