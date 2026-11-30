import test from 'node:test';
import assert from 'node:assert';
import { Vector3 } from 'three';
import { Rig } from '../src/physics/Rig.js';
import { TRAILERS } from '../src/physics/Trailers.js';
import { Route } from '../src/world/Route.js';
import { Ground } from '../src/world/Ground.js';
import { Scorecard } from '../src/mission/Scorecard.js';

/**
 * Checkpoints are where a player who rolled on the hill picks the move back
 * up, so each one has to be somewhere a combination can actually be set down:
 * on the route, on a straight, short of the thing it is named for, and with
 * every unit of the longest trailer in the yard standing on pavement.
 */
const route = new Route();
const ground = new Ground(route);

test('checkpoints run in order along the route, starting at the terminal', () => {
  const cps = route.checkpoints;
  assert.strictEqual(cps[0].id, 'start');
  assert.strictEqual(cps[0].s, route.staging.s);
  for (let i = 1; i < cps.length; i++) {
    assert.ok(cps[i].s > cps[i - 1].s, `${cps[i].name} is behind ${cps[i - 1].name}`);
  }
  assert.ok(cps.at(-1).s < route.destination.s, 'the last checkpoint is past the delivery point');
  assert.strictEqual(new Set(cps.map((c) => c.id)).size, cps.length, 'two checkpoints share an id');
});

test('an unknown checkpoint id falls back to the start rather than throwing', () => {
  assert.strictEqual(route.checkpoint('nowhere').id, 'start');
  assert.strictEqual(route.checkpoint(undefined).id, 'start');
  assert.strictEqual(route.checkpoint('hill').name, 'Prospect Hill');
});

test('every checkpoint is on a straight, and not inside a flagged corner', () => {
  for (const cp of route.checkpoints) {
    const radius = 1 / Math.max(1e-6, route.curvatureAt(cp.s));
    console.log(`  ${cp.name.padEnd(22)} ${cp.s.toFixed(0).padStart(6)} m   radius ${radius > 5000 ? 'straight' : `${radius.toFixed(0)} m`}`);
    assert.ok(radius > 300, `${cp.name} is on a ${radius.toFixed(0)} m curve`);
    for (const c of route.tightCorners) {
      assert.ok(cp.s < c.s - 120 || cp.s > c.s + 240,
        `${cp.name} starts the load inside ${c.name}`);
    }
  }
});

test('every trailer stands on its wheels, on the pavement, at every checkpoint', () => {
  for (const spec of TRAILERS) {
    for (const cp of route.checkpoints) {
      const rig = new Rig({ trailer: spec.id });
      // The game clamps the start so a long trailer's tail is not behind the
      // beginning of the road; the checkpoints after it never need that.
      const s = Math.max(cp.s, rig.combinationLength + 30);
      rig.placeAt(
        route.positionAt(s, route.convoyLaneOffset(s), new Vector3()),
        route.headingAt(s),
        ground
      );
      rig.air.psi = 120;
      for (let i = 0; i < 400; i++) rig.step(1 / 200, ground);

      for (const u of rig.units) {
        const p = u.body.position;
        assert.ok(Number.isFinite(p.y), `${spec.id} at ${cp.name}: ${u.name} position NaN`);
        const q = route.project(p.x, p.z, {});
        const outside = Math.abs(q.lateral) - route.halfWidthAt(q.s);
        assert.ok(outside < 0, `${spec.id} at ${cp.name}: the ${u.name} is ${outside.toFixed(1)} m off the pavement`);
        const grounded = u.wheels.filter((w) => w.grounded).length;
        assert.ok(grounded >= u.wheels.length - 1,
          `${spec.id} at ${cp.name}: only ${grounded} of the ${u.name}'s ${u.wheels.length} wheels on the road`);
      }
      assert.ok(rig.telemetry.rollover < 0.5,
        `${spec.id} at ${cp.name}: rollover ${rig.telemetry.rollover.toFixed(2)} standing still`);
    }
  }
});

test('a run picked up at a checkpoint is only scored from there', () => {
  const cp = route.checkpoint('foundry');
  const card = new Scorecard(route, 4).skipTo(cp.s);
  assert.strictEqual(card.distanceMi, 0);
  // Every junction behind the checkpoint counts as seen, so the debrief does
  // not report the escorts as having missed junctions nobody drove through.
  for (const j of route.junctions) {
    if (j.s <= cp.s) assert.ok(card._seenJunctions.has(j.name), `${j.name} reported as missed`);
  }
  // And the sheet counts only the junctions still ahead of it.
  const ahead = route.junctions.filter((j) => j.s > cp.s).length;
  const line = card.lines.find((l) => l.label === 'Junctions held');
  assert.strictEqual(line.value, `0 of ${ahead}`);
  assert.ok(ahead > 0 && ahead < route.junctions.length);
});
