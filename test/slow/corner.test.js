import test from 'node:test';
import assert from 'node:assert';
import { Vector3 } from 'three';
import { Rig } from '../../src/physics/Rig.js';
import { TRAILERS } from '../../src/physics/Trailers.js';
import { Route } from '../../src/world/Route.js';
import { Ground } from '../../src/world/Ground.js';

/**
 * The tightest corner on the route, driven by the same unremarkable autopilot
 * the mission test uses: hold the advisory speed, aim at the middle of the
 * permitted lane.
 *
 * This is the assertion that matters for a catalogue of trailers. A spec can be
 * internally consistent and still be undrivable -- a rear group that steers the
 * wrong way, or a wheelbase nothing can get round a sixty-metre radius with.
 */
function driveCorner(id, corner, route, ground) {
  const rig = new Rig({ trailer: id });
  const start = corner.s - 320;
  rig.placeAt(
    route.positionAt(start, route.convoyLaneOffset(start), new Vector3()),
    route.headingAt(start),
    ground
  );
  rig.air.psi = 120;
  rig.air.parkingBrake = false;
  for (let i = 0; i < 300; i++) rig.step(1 / 200, ground);

  const dt = 1 / 150;
  const proj = {};
  let peakRollover = 0;
  let worstOffPavement = -Infinity;
  let s = start;

  for (let i = 0; i < 150 * 260; i++) {
    const p = rig.tractor.body.position;
    route.project(p.x, p.z, proj);
    s = proj.s;
    if (s > corner.s + 300) break;

    let target = route.advisorySpeedAt(s);
    const lookahead = Math.min(260, 60 + Math.abs(rig.speedMph) * 6);
    for (let d = 20; d <= lookahead; d += 40) {
      target = Math.min(target, route.advisorySpeedAt(s + d) + 4);
    }
    const err = target - rig.speedMph;
    rig.throttle = Math.max(0, Math.min(1, err * 0.22));
    rig.brake = Math.max(0, Math.min(0.75, -err * 0.10));

    const aimS = s + Math.max(18, Math.abs(rig.speedMph) * 1.5);
    const aim = route.positionAt(aimS, route.convoyLaneOffset(aimS), new Vector3());
    const fwd = rig.tractor.body.localToWorldDir(new Vector3(0, 0, 1), new Vector3());
    const right = rig.tractor.body.localToWorldDir(new Vector3(-1, 0, 0), new Vector3());
    const toAim = aim.sub(p);
    rig.steerInput = Math.max(-1, Math.min(1,
      Math.atan2(toAim.dot(right), Math.max(1, toAim.dot(fwd))) * 2.2));

    rig.powertrain.autoShift(dt, 0.512, rig.tractor.forwardSpeed);
    rig.step(dt, ground);

    peakRollover = Math.max(peakRollover, rig.telemetry.rollover);
    for (const u of rig.units) {
      const q = route.project(u.body.position.x, u.body.position.z, {});
      worstOffPavement = Math.max(worstOffPavement, Math.abs(q.lateral) - route.halfWidthAt(q.s));
    }
  }
  return { peakRollover, worstOffPavement, reached: s };
}

test('every trailer gets round the tightest corner on the route', () => {
  const route = new Route();
  const ground = new Ground(route);
  const corner = route.tightCorners.reduce((a, b) => (a.radius < b.radius ? a : b));

  for (const spec of TRAILERS) {
    const run = driveCorner(spec.id, corner, route, ground);
    console.log(
      `  ${spec.id.padEnd(9)} peak rollover ${run.peakRollover.toFixed(2)}, `
      + `worst unit ${run.worstOffPavement > 0 ? '+' : ''}${run.worstOffPavement.toFixed(1)} m `
      + `outside the pavement edge`
    );
    assert.ok(run.reached > corner.s,
      `${spec.id} never made it round ${corner.name}`);
    assert.ok(run.peakRollover < 0.9,
      `${spec.id} came within ${(run.peakRollover * 100).toFixed(0)}% of rolling on ${corner.name}`);
    // A unit's centre may reach the edge of the pavement -- these corners are
    // taken using all of it -- but nothing should be out in the verge.
    assert.ok(run.worstOffPavement < 2.0,
      `${spec.id} put a unit ${run.worstOffPavement.toFixed(1)} m off the pavement on ${corner.name}`);
  }
});
