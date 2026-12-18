// Inputs are already projected rows for ONE route. Never reorder either trace
// or use durations to match requests: latency is one of the signals we measure.
function sameKnownStatus(a, b) {
  return a.status !== 0 && a.status === b.status;
}

// For highly imbalanced traces, keep a matching prefix and suffix. Pair the
// remaining middle by position. This deliberately does not claim optimality.
function anchoredOffsets(short, long, extra) {
  let start = 0;
  let end = short.length;
  while (start < end && sameKnownStatus(short[start], long[start])) start++;
  while (end > start && sameKnownStatus(short[end - 1], long[end - 1 + extra])) end--;
  return short.map((_, i) => i >= end ? extra : 0);
}

// Map every request in the shorter trace to one request in the longer trace.
// Only the excess can be unpaired. Maximize the number of known equal statuses.
// score[i, j] is the best remaining score after pairing i and skipping j rows.
// Walking forward, prefer pairing now over an equally good later match.
function bestOffsets(short, long, extra) {
  const width = extra + 1;
  const score = new Uint16Array((short.length + 1) * width);
  for (let i = short.length - 1; i >= 0; i--) {
    for (let j = extra; j >= 0; j--) {
      const k = i * width + j;
      const match = score[k + width] + Number(sameKnownStatus(short[i], long[i + j]));
      score[k] = j === extra ? match : Math.max(match, score[k + 1]);
    }
  }

  let ambiguous = false;
  let j = 0;
  const offsets = short.map((row, i) => {
    while (j < extra) {
      const k = i * width + j;
      const match = score[k + width] + Number(sameKnownStatus(row, long[i + j]));
      if (match >= score[k + 1]) {
        if (match === score[k + 1]) ambiguous = true;
        break;
      }
      j++;
    }
    return j;
  });
  return { offsets, ambiguous };
}

// "ambiguous" describes tied scores or the fallback, not factual certainty.
// Even a unique best alignment cannot identify a user's actions or retries.
export function pairOccurrences(a, b) {
  const swap = a.length > b.length;
  const short = swap ? b : a;
  const long = swap ? a : b;
  const extra = long.length - short.length;
  if (!extra || !short.length) {
    const pairs = long.map((_, i) => ({ a: a[i] ?? null, b: b[i] ?? null }));
    return { pairs, mode: 'ordinal', ambiguous: false };
  }

  // Cap the sum across all routes at 64 cells per input row. With two
  // 10,000-row inputs this is at most 2,560,000 bytes for the score tables.
  const cells = (short.length + 1) * (extra + 1);
  const fallback = cells > 64 * (a.length + b.length);
  const { offsets, ambiguous } = fallback
    ? { offsets: anchoredOffsets(short, long, extra), ambiguous: true }
    : bestOffsets(short, long, extra);
  let i = 0;
  const pairs = long.map((row, k) => {
    const partner = i < short.length && i + offsets[i] === k ? short[i++] : null;
    return swap ? { a: row, b: partner } : { a: partner, b: row };
  });
  return { pairs, mode: fallback ? 'fallback' : 'aligned', ambiguous };
}
