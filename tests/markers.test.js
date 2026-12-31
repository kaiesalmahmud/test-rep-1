import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleMarkers, lineStretches, lineKey, MARKER_SIZE, MIN_MARKER_GAP } from '../site/js/markers.js';

// Standard Web Mercator projection matching Leaflet's EPSG:3857 map.project.
function project({ lat, lon }, zoom) {
  const scale = 256 * 2 ** zoom;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const x = ((lon + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

// 24 evenly spaced points from Seattle to Minneapolis. On a 375px-wide screen
// (293px usable after page and fitBounds padding), the first zoom level is 3.
function seattleToMinneapolis(levels = {}) {
  return Array.from({ length: 24 }, (_, i) => {
    const t = i / 23;
    return {
      lat: 47.6062 + (44.9778 - 47.6062) * t,
      lon: -122.3321 + (-93.2650 - -122.3321) * t,
      level: levels[i] ?? 0,
    };
  });
}

test('keeps markers from overlapping for Seattle to Minneapolis at the first zoom level', () => {
  const points = seattleToMinneapolis();
  const keep = visibleMarkers(points, (point) => project(point, 3));
  assert.ok(keep.size >= 2 && keep.size < points.length);
  assert.ok(keep.has(0) && keep.has(points.length - 1));

  const kept = [...keep];
  for (let i = 0; i < kept.length; i++) {
    for (let j = i + 1; j < kept.length; j++) {
      const a = project(points[kept[i]], 3);
      const b = project(points[kept[j]], 3);
      assert.ok(
        Math.abs(a.x - b.x) >= MARKER_SIZE || Math.abs(a.y - b.y) >= MARKER_SIZE,
        `markers ${kept[i]} and ${kept[j]} overlap`,
      );
    }
  }
});

test('brings hidden markers back when zooming in', () => {
  const points = seattleToMinneapolis();
  const counts = [3, 4, 5, 6].map((zoom) => visibleMarkers(points, (point) => project(point, zoom)).size);
  assert.ok(counts[1] > counts[0], `expected zoom 4 (${counts[1]}) > zoom 3 (${counts[0]})`);
  assert.ok(counts[2] > counts[1], `expected zoom 5 (${counts[2]}) > zoom 4 (${counts[1]})`);
  assert.equal(counts[3], 24);
});

test('keeps the most hazardous points when markers overlap', () => {
  const points = seattleToMinneapolis({ 1: 2, 2: 1, 22: 1 });
  const keep = visibleMarkers(points, (point) => project(point, 3));
  assert.ok(keep.has(1), 'hazardous point should stay visible');
  assert.ok(!keep.has(0), 'fine start should yield to nearby hazard');
  assert.ok(!keep.has(2), 'care point should yield to nearby hazard');
  assert.ok(keep.has(22), 'care point should stay visible over fine end');
  assert.ok(!keep.has(23), 'fine end should yield to nearby care point');

  const stacked = [{ level: 0, x: 0, y: 0 }, { level: 1, x: 0, y: 0 }, { level: 2, x: 0, y: 0 }];
  assert.deepEqual([...visibleMarkers(stacked, (point) => point)], [2]);
});

test('avoids bounding-box overlap on diagonals and handles boundaries and short lists', () => {
  const identity = (point) => point;
  assert.equal(visibleMarkers([{ level: 0, x: 0, y: 0 }, { level: 0, x: MIN_MARKER_GAP, y: 0 }], identity).size, 2);
  assert.equal(visibleMarkers([{ level: 0, x: 0, y: 0 }, { level: 0, x: MIN_MARKER_GAP - 1, y: 0 }], identity).size, 1);
  // Diagonal distance is ~35.4px (> 32px), but 32x32 marker boxes would still overlap.
  assert.equal(visibleMarkers([{ level: 0, x: 0, y: 0 }, { level: 0, x: 25, y: 25 }], identity).size, 1);
  assert.equal(visibleMarkers([], identity).size, 0);
  assert.deepEqual([...visibleMarkers([{ level: 1, x: 10, y: 20 }], identity)], [0]);
});

const along = (levels) => levels.map((level, i) => ({ level, time: i * 100 }));
const pieces = (levels, alerts) => lineStretches(along(levels), alerts).map(({ from, to, level }) => [from.time, to.time, level]);

test('colors each part of the line by the worse of its two ends', () => {
  assert.deepEqual(pieces([0, 0, 1, 2, 0]), [[0, 100, 0], [100, 200, 1], [200, 400, 2]]);
});

test('colors the line where an official alert is graver than the forecast', () => {
  const alert = (level, from, to) => ({ level, stretches: [{ from: { time: from }, to: { time: to } }] });
  assert.deepEqual(pieces([0, 0, 0, 0], [alert(1, 150, 300)]), [[0, 150, 0], [150, 300, 1]]);
  assert.deepEqual(pieces([0, 0, 2, 0], [alert(1, 50, 250)]), [[0, 50, 0], [50, 100, 1], [100, 300, 2]]);
  assert.deepEqual(pieces([0, 0, 0], [alert(1, 0, 200), alert(2, 120, 140)]), [[0, 120, 1], [120, 140, 2], [140, 200, 1]]);
  // Known for one forecast point only.
  assert.deepEqual(pieces([0, 0, 0, 0], [alert(1, 300, 300)]), [[0, 200, 0], [200, 300, 1]]);
  // A storm that only touches the road, between two forecast points.
  assert.deepEqual(pieces([0, 0, 0, 0], [alert(2, 150, 150)]), [[0, 100, 0], [100, 200, 2], [200, 300, 0]]);
  // Another alert that ends close by takes nothing away.
  assert.deepEqual(pieces([0, 0, 0], [alert(2, 100, 100), alert(1, 0, 50)]), [[0, 200, 2]]);
});

test('lists in the key only what the line shows', () => {
  const key = (levels, light = {}, alerts = []) => lineKey(lineStretches(along(levels), alerts), { dark: [], glare: [], ...light });
  assert.deepEqual(key([0, 0]), ['fine']);
  // The point that is fine is only passed on a part that needs care.
  assert.deepEqual(key([1, 0]), ['care']);
  assert.deepEqual(key([0, 0, 2, 2, 1, 1], { dark: [{}], glare: [{}, {}] }), ['fine', 'care', 'hazard', 'glare', 'night']);
  assert.deepEqual(key([0, 0, 0.5, 0.5, 1]), ['fine', 'unsure', 'care']);
  assert.deepEqual(key([0, 0], { dark: [{}] }), ['fine', 'night']);
  assert.deepEqual(key([0, 0], { glare: [{}] }), ['fine', 'glare']);
  assert.deepEqual(key([0, 0], {}, [{ level: 2, stretches: [{ from: { time: 0 }, to: { time: 100 } }] }]), ['hazard']);
});
