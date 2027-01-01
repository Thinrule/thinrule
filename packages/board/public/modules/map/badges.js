export function renderRailScreenBadgesHtml(summary) {
  const parts = [];
  if (summary.ready_for_review > 0) {
    parts.push(`<span class="rail-cmt-pill st-review" data-tip="To Review: ${summary.ready_for_review}">${summary.ready_for_review}</span>`);
  }
  if (summary.in_progress > 0) {
    parts.push(`<span class="rail-cmt-pill st-progress" data-tip="In Work: ${summary.in_progress}">${summary.in_progress}</span>`);
  }
  if (parts.length === 0 && summary.accepted) {
    parts.push(`<span class="rail-ok-check" data-tip="Approved">\u2713</span>`);
  }
  return parts.join('');
}
