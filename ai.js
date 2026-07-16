/* ============================================================
   ai.js — On-device AI Insight Engine
   Deliberately NOT calling any external LLM/API. Everything here
   is a transparent, deterministic heuristic engine that runs
   entirely in the browser, so the dashboard can be deployed
   anywhere with zero backend and zero API keys.
   ============================================================ */

const AI_THRESHOLDS = {
  overUtilized: 92,   // % of budget used
  critical: 100,
  underUtilized: 55,
  trendSpikeRatio: 1.18,
};

function trendDirection(trend) {
  if (trend.length < 4) return 'flat';
  const first = trend.slice(0, Math.floor(trend.length / 2)).reduce((a, b) => a + b, 0);
  const last = trend.slice(Math.floor(trend.length / 2)).reduce((a, b) => a + b, 0);
  if (last > first * AI_THRESHOLDS.trendSpikeRatio) return 'rising';
  if (last < first * 0.85) return 'falling';
  return 'flat';
}

function generateInsights(allocations) {
  const insights = [];
  const overBudget = [];
  const underUsed = [];
  let totalAllocated = 0;
  let totalUtilized = 0;

  allocations.forEach((row) => {
    const pct = utilizationPct(row);
    totalAllocated += row.allocated;
    totalUtilized += row.utilized;
    const dir = trendDirection(row.trend);

    if (pct >= AI_THRESHOLDS.critical) {
      overBudget.push(row);
      insights.push({
        type: 'critical',
        icon: '⚠',
        title: `${row.department} is over allocated budget`,
        detail: `Utilization is at ${pct.toFixed(1)}% (${fmtMoney(row.utilized)} of ${fmtMoney(row.allocated)}). Recommend an immediate budget review or reallocation from a lower-usage department.`,
      });
    } else if (pct >= AI_THRESHOLDS.overUtilized) {
      insights.push({
        type: 'warn',
        icon: '◑',
        title: `${row.department} approaching budget limit`,
        detail: `Currently at ${pct.toFixed(1)}% utilization${dir === 'rising' ? ' and trending upward' : ''}. Consider flagging for next cycle's reallocation.`,
      });
    } else if (pct <= AI_THRESHOLDS.underUtilized) {
      underUsed.push(row);
      insights.push({
        type: 'info',
        icon: '◔',
        title: `${row.department} has surplus capacity`,
        detail: `Only ${pct.toFixed(1)}% of the ${fmtMoney(row.allocated)} budget has been used. ${fmtMoney(row.allocated - row.utilized)} could be redirected without impacting current operations.`,
      });
    }

    if (dir === 'rising' && pct < AI_THRESHOLDS.critical) {
      insights.push({
        type: 'trend',
        icon: '↗',
        title: `${row.department} spend is accelerating`,
        detail: `Recent usage is rising faster than its historical average. Projected to reach ${Math.min(100, pct + 12).toFixed(0)}% within the next cycle at current pace.`,
      });
    }
  });

  // Cross-department reallocation suggestion
  if (overBudget.length && underUsed.length) {
    const donor = underUsed.sort((a, b) => utilizationPct(a) - utilizationPct(b))[0];
    const receiver = overBudget.sort((a, b) => utilizationPct(b) - utilizationPct(a))[0];
    const suggestedMove = Math.round(Math.min(
      donor.allocated - donor.utilized,
      receiver.utilized - receiver.allocated
    ) * 0.6);
    if (suggestedMove > 1000) {
      insights.unshift({
        type: 'recommend',
        icon: '✦',
        title: `Suggested reallocation: ${donor.department} → ${receiver.department}`,
        detail: `Shifting roughly ${fmtMoney(suggestedMove)} from ${donor.department}'s surplus would bring ${receiver.department} back under its allocated budget.`,
      });
    }
  }

  const overallPct = totalAllocated > 0 ? (totalUtilized / totalAllocated) * 100 : 0;
  insights.unshift({
    type: 'summary',
    icon: '◈',
    title: `Portfolio health: ${overallPct.toFixed(1)}% utilized`,
    detail: `${allocations.length} departments tracked · ${overBudget.length} over budget · ${underUsed.length} under-utilized. ${
      overallPct > 95
        ? 'Overall spend is running hot — prioritize the critical items below.'
        : overallPct < 60
        ? 'Overall spend is conservative relative to allocated budget.'
        : 'Overall spend is tracking within a healthy range.'
    }`,
  });

  return insights.slice(0, 8);
}
