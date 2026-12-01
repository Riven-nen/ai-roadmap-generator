export type CompletionTier = {
  key: "early" | "partial" | "substantial" | "near_complete";
  label: string;
  shortLabel: string;
};

/**
 * Matches Table 3 of the capstone document:
 * 90–100% near-complete, 75–89% substantial, 50–74% partial, below 50% early.
 */
export function getCompletionTier(percent: number): CompletionTier {
  const value = Number.isFinite(percent) ? percent : 0;

  if (value >= 90) {
    return {
      key: "near_complete",
      label: "Near-complete coverage",
      shortLabel: "Near-complete",
    };
  }

  if (value >= 75) {
    return {
      key: "substantial",
      label: "Substantial coverage",
      shortLabel: "Substantial",
    };
  }

  if (value >= 50) {
    return {
      key: "partial",
      label: "Partial coverage",
      shortLabel: "Partial",
    };
  }

  return {
    key: "early",
    label: "Early coverage",
    shortLabel: "Early",
  };
}

export function getProgressPercent(completed: number, total: number) {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((completed / total) * 100)));
}
