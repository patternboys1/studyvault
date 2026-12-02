const asDate = (value) => {
  if (!value) return null;
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const byNewestFirst = (first, second) =>
  (asDate(second.completedAt)?.getTime() || 0)
    - (asDate(first.completedAt)?.getTime() || 0)
  || String(first.id || "").localeCompare(String(second.id || ""));

const createAttemptSummary = (attempt) => {
  const completedAt = asDate(attempt.completedAt);
  return {
    id: attempt.id,
    subjectId: attempt.subjectId || "",
    subjectName: attempt.subjectName || "Unknown",
    year: attempt.year || "",
    score: Number(attempt.score) || 0,
    correctCount: Number(attempt.correctCount) || 0,
    answeredCount: Number(attempt.answeredCount) || 0,
    totalQuestions: Number(attempt.totalQuestions) || 0,
    completedAt: completedAt?.toISOString() || null,
  };
};

const emptyStats = () => ({
  totalScore: 0,
  attemptCount: 0,
  totalQuestions: 0,
  answeredCount: 0,
  subjectStats: {},
});

const updateSubjectStats = (subjectStats, attemptSummary) => {
  const subjectKey = `subject:${encodeURIComponent(
    String(attemptSummary.subjectId || attemptSummary.subjectName || "unknown"),
  )}`;
  const current = subjectStats[subjectKey] || {
    subjectId: attemptSummary.subjectId,
    subjectName: attemptSummary.subjectName,
    totalScore: 0,
    attemptCount: 0,
    recentScores: [],
  };
  const recentScores = [
    ...current.recentScores,
    {
      id: attemptSummary.id,
      score: attemptSummary.score,
      completedAt: attemptSummary.completedAt,
    },
  ].sort(byNewestFirst).slice(0, 2);

  return {
    ...subjectStats,
    [subjectKey]: {
      subjectId: attemptSummary.subjectId,
      subjectName: attemptSummary.subjectName,
      totalScore: current.totalScore + attemptSummary.score,
      attemptCount: current.attemptCount + 1,
      recentScores,
    },
  };
};

const updatePeriodStats = (periodStats, periodKey, attemptSummary) => {
  const current = periodStats[periodKey] || emptyStats();
  return {
    ...periodStats,
    [periodKey]: {
      totalScore: current.totalScore + attemptSummary.score,
      attemptCount: current.attemptCount + 1,
      subjectStats: updateSubjectStats(current.subjectStats || {}, attemptSummary),
    },
  };
};

export function addAttemptToSummary(current = {}, attempt) {
  const score = Number(attempt.score);
  if (!Number.isFinite(score)) return current;

  const attemptSummary = createAttemptSummary(attempt);
  const completedAt = asDate(attemptSummary.completedAt);
  const monthKey = completedAt?.toISOString().slice(0, 7);
  const dayKey = completedAt?.toISOString().slice(0, 10);
  const previous = { ...emptyStats(), ...current };
  const summary = {
    ...previous,
    userId: attempt.userId || current.userId || "",
    totalScore: previous.totalScore + score,
    attemptCount: previous.attemptCount + 1,
    totalQuestions: previous.totalQuestions + attemptSummary.totalQuestions,
    answeredCount: previous.answeredCount + attemptSummary.answeredCount,
    subjectStats: updateSubjectStats(previous.subjectStats || {}, attemptSummary),
    recentAttempts: [
      ...(previous.recentAttempts || []),
      attemptSummary,
    ].sort(byNewestFirst).slice(0, 50),
    recentDays: [...new Set([
      ...(previous.recentDays || []),
      ...(dayKey ? [dayKey] : []),
    ])].sort((first, second) => second.localeCompare(first)).slice(0, 7),
    monthlyStats: monthKey
      ? updatePeriodStats(previous.monthlyStats || {}, monthKey, attemptSummary)
      : previous.monthlyStats || {},
  };

  summary.averageScore = Math.round(summary.totalScore / summary.attemptCount);
  return summary;
}
