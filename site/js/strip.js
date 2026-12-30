// Makes a small picture of the whole drive out of the rows of the road.

const ICON_GAP = 13; // Percent of the width that one icon takes.

// Every place is in percent of the way. `sky` has the colors from start to finish,
// `road` the surface of each part, `levels` how rough each part is, and `icons` the
// weather that fits, the roughest first.
export function stripOf(rows, pieces) {
  const length = rows.at(-1).distance;
  const at = ({ distance }) => (length ? (100 * distance) / length : 0);
  const parts = rows.slice(0, -1).map((row, i) => ({ row, colors: skyFrom(row, rows[i + 1]), from: at(row), to: at(rows[i + 1]) })).filter(({ from, to }) => to > from);
  const road = [];
  for (const { row: { surface }, from, to } of parts) {
    if (road.at(-1)?.surface === surface) road.at(-1).to = to;
    else road.push({ surface, from, to });
  }
  return {
    sky: parts.flatMap(({ row, colors: [first, last], from, to }) => [[first, from], ...row.skyBetween.map((point) => [point.sky, at(point)]), [last, to]]),
    road,
    levels: pieces.map(({ from, to, level }) => ({ level, from: at(from), to: at(to) })),
    icons: iconsThatFit(rows.flatMap(({ kind, points }) => (kind === 'weather' ? points : [])).map((point) => ({ icon: point.icon, level: point.level, isDay: isDayAt(rows, point), at: at(point) }))),
  };
}

// The row of a sunset is still by day, but the way on from there is not.
function skyFrom(row, next) {
  return row.kind === 'turn' && next.isDay !== row.isDay ? [row.skyBetween[0]?.sky ?? next.sky, next.sky] : [row.sky, row.skyAfter];
}

function isDayAt(rows, { time }) {
  const row = rows.findLast((other) => other.time <= time);
  return row.kind === 'turn' ? row.name === 'Sunrise' : row.isDay;
}

function iconsThatFit(icons) {
  const kept = [];
  for (const icon of [...icons].sort((a, b) => b.level - a.level || a.at - b.at)) {
    if (kept.every((other) => Math.abs(other.at - icon.at) >= ICON_GAP)) kept.push(icon);
  }
  return kept.sort((a, b) => a.at - b.at);
}
