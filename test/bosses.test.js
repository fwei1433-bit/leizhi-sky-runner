import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANE_CENTERS } from '../src/config.js';
import { advanceBoss, bossAction, bossCanMelee, bossCanParry, bossParry, bossPrompt, bossScoutElbow, createBoss } from '../src/bosses.js';
import { flightSpeed, getLevel } from '../src/levels.js';
import { SPECIALS, makeSpecial, setSpecialBeat, specialConnects } from '../src/boss-specials.js';
import { impactReason } from '../src/battle-sound.js';

const step = 1 / 60;

function advanceUntil(boss, player, predicate, speed) {
  for (let frame = 0; frame < 600; frame++) {
    if (predicate()) return;
    evadeSpecial(boss, player);
    advanceBoss(boss, step, player, speed);
  }
  assert.fail('phase did not advance: ' + boss.phase);
}

function evadeSpecial(boss, player) {
  if (!boss.special) return;
  const { height, lanes } = boss.special;
  player.y = height === 'low' ? 1.6 : 0;
  if (height === 'any') player.x = LANE_CENTERS.find((_, lane) => !lanes.includes(lane));
}

test('each new manoeuvre has a valid response and its own impact cue', () => {
  const names = new Set();
  for (const kind of ['laser','ram','carrier']) for (let sequence=0;sequence<2;sequence++) {
    for (let origin=0;origin<5;origin++) {
      const s = makeSpecial(kind, sequence, origin);
      names.add(s.key);
      assert.ok(impactReason(s.key+'Collision'));
      for (s.beat=0;s.beat<SPECIALS[s.key].beats;s.beat++) {
        setSpecialBeat(s,4-origin);
        assert.ok(LANE_CENTERS.some((_,lane) => [0,1.7].some(y=>!specialConnects(s,lane,y))));
        assert.ok(LANE_CENTERS.some((_,lane) => [0,1.7].some(y=>specialConnects(s,lane,y))));
      }
    }
  }
  assert.equal(names.size,6);
});

function avoidLanes(boss, player) {
  if (boss.phase === 'warning' || boss.phase === 'attack') {
    player.x = LANE_CENTERS.find((_, lane) => !boss.lanes.includes(lane));
  }
  player.y = boss.phase === 'shockwave' ? 1.5 : 0;
}

function reachWeakness(boss, player, speed) {
  const attacks = new Set();
  for (let i = 0; i < 440; i++) {
    if (boss.phase === 'vulnerable') {
      player.y = 0;
      return attacks;
    }
    if (boss.special) attacks.add(boss.special.key);
    else if (boss.phase === 'warning') attacks.add(boss.kind);
    avoidLanes(boss, player);
    evadeSpecial(boss, player);
    assert.ok(!advanceBoss(boss, step, player, speed)?.endsWith('Collision'));
  }
  assert.fail('clean assault did not expose the boss');
}

test('laser and charge leave a safe lane and take damage only from a correctly timed melee hit', () => {
  for (const level of [5, 15]) {
    const boss = createBoss(level, () => 0.5);
    const player = { x: 0, y: 0 };
    const speed = flightSpeed(getLevel(level), 60);
    assert.equal(boss.maxHp, 4);
    const patterns = [];
    while (boss.hp) {
      player.x = 0;
      advanceUntil(boss, player, () => ['warning', 'specialWarn'].includes(boss.phase), speed);
      assert.equal(bossAction(boss, player), null);
      const pattern = boss.special?.key ?? boss.kind;
      patterns.push(pattern);
      assert.deepEqual([...reachWeakness(boss, player, speed)], [pattern]);
      const initialZ = boss.z;
      const alongsideX = LANE_CENTERS[boss.weakLane === 4 ? 3 : boss.weakLane + 1];
      player.x = alongsideX;
      assert.equal(bossAction(boss, player), null, 'F should not strike a distant aircraft');
      advanceBoss(boss, step, player, speed);
      assert.ok(initialZ - boss.z > 0 && initialZ - boss.z < speed * step);
      advanceUntil(boss, player, () => bossCanMelee(boss, player), speed);
      assert.equal(bossPrompt(boss, player).key, 'F');
      const hp = boss.hp;
      assert.equal(bossAction(boss, player), 'elbow');
      assert.equal(bossAction(boss, player), null);
      assert.equal(boss.hp, hp);
      advanceUntil(boss, player, () => boss.hp < hp, speed);
      assert.equal(boss.hp, hp - 1);
    }
    assert.equal(boss.phase, 'victory');
    assert.deepEqual(patterns, level === 5 ? ['laser', 'iris', 'lattice', 'laser'] : ['ram', 'pincer', 'wake', 'ram']);
  }
});

test('all six laser pulses alternate lanes, then the fighter slows down even if a pulse hit', () => {
  const boss = createBoss(5, () => 0.5);
  const player = { x: 0, y: 2 };
  const speed = flightSpeed(getLevel(5), 60);
  const pulses = [];
  let collisions = 0;
  for (let i = 0; i < 620 && boss.phase !== 'vulnerable'; i++) {
    if (boss.phase === 'warning' && !pulses[boss.salvo]) {
      pulses.push(boss.lanes);
      if (boss.salvo !== 0) avoidLanes(boss, player);
    }
    if (advanceBoss(boss, step, player, speed) === 'laserCollision') collisions++;
  }
  assert.deepEqual(pulses, [[0, 2, 4], [1, 3], [0, 2, 4], [1, 3], [0, 2, 4], [1, 3]]);
  assert.equal(collisions, 1);
  assert.equal(boss.phase, 'vulnerable');
  assert.match(bossPrompt(boss, player).text, /从侧面追近/);
  assert.equal(bossAction(boss, player), null);
});

test('charge uses one contiguous pass and one jump check before weakening', () => {
  for (const jump of [false, true]) {
    const boss = createBoss(15, () => 0.83);
    const player = { x: 0, y: 0 };
    const speed = flightSpeed(getLevel(15), 60);
    const masks = [];
    for (let i = 0; i < 450 && boss.phase !== 'shockwave'; i++) {
      if (boss.phase === 'warning' && !masks[boss.salvo]) masks.push(boss.lanes.slice());
      avoidLanes(boss, player);
      assert.ok(!advanceBoss(boss, step, player, speed)?.endsWith('Collision'));
    }
    assert.deepEqual(masks.map(lanes => lanes.length), [3]);
    assert.ok(masks.every(lanes => lanes.every((lane, index) => lane === lanes[0] + index)));
    assert.equal(boss.phase, 'shockwave');
    player.y = jump ? 1.8 : 0;
    let result;
    while (boss.phase === 'shockwave') result = advanceBoss(boss, step, player, speed);
    assert.equal(result, jump ? 'weak' : 'shockCollision');
    assert.equal(boss.phase, 'vulnerable');
  }
});

test('same-lane contact damages the player and matching speed prevents the boss passing behind', () => {
  const boss = createBoss(5, () => 0.5);
  const player = { x: 0, y: 0 };
  const speed = flightSpeed(getLevel(5), 60);
  advanceUntil(boss, player, () => boss.phase === 'warning', speed);
  reachWeakness(boss, player, speed);
  const firstX = boss.x;
  player.x = LANE_CENTERS[boss.weakLane];
  let collisions = 0;
  for (let i = 0; i < 336; i++) {
    const event = advanceBoss(boss, step, player, speed);
    if (event === 'bodyCollision') collisions++;
    assert.ok(boss.z > 0);
    assert.equal(bossAction(boss, player), null);
  }
  assert.equal(collisions, 1, 'sustained overlap must not repeatedly deal damage');
  assert.ok(Math.abs(boss.x - firstX) < 0.02, 'weak boss must hold its lane');
  const formation = boss.z;
  advanceBoss(boss, 0.2, player, speed);
  assert.equal(boss.z, formation);
  advanceUntil(boss, player, () => boss.phase === 'breakaway', speed);
  assert.equal(bossPrompt(boss, player).key, undefined);
  const closeZ = boss.z;
  advanceBoss(boss, 0.16, player, speed);
  assert.ok(boss.z - closeZ > 20, 'the recovered boss should fly away quickly');
  advanceUntil(boss, player, () => boss.phase === 'specialWarn', speed);
  assert.equal(boss.hp, boss.maxHp);
});

test('jumping or losing the side-by-side position before contact causes a whiff', () => {
  const boss = createBoss(15, () => 0.5);
  const player = { x: 0, y: 0 };
  const speed = flightSpeed(getLevel(15), 60);
  advanceUntil(boss, player, () => boss.phase === 'warning', speed);
  reachWeakness(boss, player, speed);
  player.x = LANE_CENTERS[boss.weakLane === 4 ? 3 : boss.weakLane + 1];
  advanceUntil(boss, player, () => bossCanMelee(boss, player), speed);
  assert.equal(bossPrompt(boss, { ...player, y: 2 }).key, undefined);
  assert.equal(bossAction(boss, player), 'elbow');
  player.y = 2;
  let event;
  for (let i = 0; i < 25 && !event; i++) event = advanceBoss(boss, step, player, speed);
  assert.equal(event, 'elbowMiss');
  assert.equal(boss.hp, boss.maxHp);
  advanceUntil(boss, player, () => boss.phase === 'breakaway', speed);
  player.y = 0;
  assert.equal(bossAction(boss, player), null);
});

test('an incoming missile can curve before lock, then holds its lane even after the player moves', () => {
  const boss = createBoss(10);
  const player = { x: 0, y: 0 };
  advanceUntil(boss, player, () => boss.phase === 'inbound');
  assert.equal(bossParry(boss, player), 'early');
  advanceUntil(boss, player, () => boss.age > 0.34);
  assert.ok(Math.abs(boss.missile.x) > 0.75, 'missile did not curve out of its launch lane');
  player.x = LANE_CENTERS[3];
  advanceUntil(boss, player, () => bossCanParry(boss, player));
  const lockedX = boss.missile.x;
  assert.equal(lockedX, player.x);
  player.x = LANE_CENTERS[1];
  assert.equal(bossParry(boss, player), null);
  while (boss.phase === 'inbound') {
    assert.equal(boss.missile.x, lockedX);
    assert.notEqual(advanceBoss(boss, step, player), 'missileCollision');
  }
  assert.equal(boss.phase, 'dodgeWarning');
  assert.equal(boss.hp, 4);
});

test('only the return crossing damages the missile boss and red missiles can only hurt the player', () => {
  const boss = createBoss(10);
  const player = { x: LANE_CENTERS[1], y: 0 };
  advanceUntil(boss, player, () => bossCanParry(boss, player));
  const { x, z } = boss.missile;
  assert.equal(bossParry(boss, player), 'parry');
  assert.equal(boss.missile.x, x);
  assert.equal(boss.missile.z, z);
  player.x = LANE_CENTERS[3];
  for (let i = 0; i < 20; i++) {
    assert.equal(boss.missile.x, x);
    assert.equal(advanceBoss(boss, step, player), null);
    assert.equal(boss.hp, 4, 'parry was counted before the rocket arrived');
  }
  advanceUntil(boss, player, () => boss.hp === 3);
  assert.equal(boss.missileResult, 'hit');
  assert.equal(boss.phase, 'dodgeWarning');
  advanceUntil(boss, player, () => boss.phase === 'dodge' && boss.missile.locked);
  assert.equal(bossParry(boss, player), null);
  let hit;
  while (boss.phase === 'dodge') hit = advanceBoss(boss, step, player);
  assert.equal(hit, 'dodgeCollision');
  advanceUntil(boss, player, () => boss.phase === 'dodge' && boss.missile.kind === 'low' && boss.missile.locked);
  assert.equal(bossParry(boss, player), null);
  player.y = 1.8;
  while (boss.phase === 'dodge') assert.notEqual(advanceBoss(boss, step, player), 'lowMissileCollision');
  assert.equal(boss.phase, 'salvoEnd');
  assert.equal(boss.hp, 3);
});

test('when the boss changes lanes a straight return misses, a perfect parry can arrive before the turn', () => {
  for (const perfect of [false, true]) {
    const boss = createBoss(10);
    boss.round = 1; // Begins on the second, evasive round.
    const player = { x: 0, y: 0 };
    advanceUntil(boss, player, () => bossCanParry(boss, player) &&
      (!perfect || boss.duration - boss.age < 0.15));
    assert.equal(bossParry(boss, player), 'parry');
    const x = boss.missile.x;
    while (boss.phase === 'reflecting') {
      assert.equal(boss.missile.x, x);
      advanceBoss(boss, step, player);
    }
    assert.equal(boss.missileResult, perfect ? 'hit' : 'miss');
    assert.equal(boss.hp, perfect ? 2 : 4);
    if (!perfect) assert.ok(Math.abs(boss.x - x) > 1.0);
  }
});

test('dodging all three incoming missiles without parrying never hurts the boss', () => {
  const boss = createBoss(10);
  const player = { x: 0, y: 0 };
  const locked = new Set();
  for (let i = 0; i < 530 && boss.phase !== 'salvoEnd'; i++) {
    if (boss.missile?.locked) {
      locked.add(boss.salvo);
      player.x = LANE_CENTERS[boss.lanes[0] === 0 ? 1 : 0];
    }
    assert.ok(!advanceBoss(boss, step, player)?.endsWith('Collision'));
  }
  assert.deepEqual([...locked], [0, 1, 2]);
  assert.equal(boss.phase, 'salvoEnd');
  assert.equal(boss.hp, boss.maxHp);
});

test('scouts must be elbowed from an adjacent lane and three parts buy one shot', () => {
  const boss = createBoss(20, () => 0.44);
  const player = { x: LANE_CENTERS[1] };
  advanceUntil(boss, player, () => boss.phase === 'patrol');
  assert.equal(boss.maxHp, 5);
  boss.nextScoutAt = Infinity;
  boss.scouts = [{ lane: 2, z: 7, seed: 0 }];
  assert.equal(bossScoutElbow(boss, player, 2), null);
  assert.equal(bossAction(boss, player), null);
  for (let hit = 0; hit < boss.maxHp; hit++) {
    advanceUntil(boss, player, () => boss.phase === 'patrol');
    player.x = LANE_CENTERS[1];
    for (let part = 0; part < 3; part++) {
      boss.scouts = [{ lane: 2, z: 2, seed: 0 }];
      assert.ok(bossScoutElbow(boss, player, 2));
      assert.equal(boss.scouts.length, 0);
    }
    assert.equal(bossAction(boss, player), null);
    const round = boss.round;
    for (let i = 0; i < 520 && boss.phase !== 'carrierWeak'; i++) {
      if (boss.carrierStrike) player.x = LANE_CENTERS.find((_, lane) => !boss.carrierStrike.lanes.includes(lane));
      evadeSpecial(boss, player);
      assert.ok(!advanceBoss(boss, step, player)?.endsWith('Collision'));
    }
    assert.equal(boss.round, round);
    assert.equal(bossPrompt(boss, player).key, 'F');
    assert.equal(bossAction(boss, player), 'launch');
    assert.equal(boss.parts, 0);
    assert.equal(bossAction(boss, player), null);
    advanceUntil(boss, player, () => boss.hp === boss.maxHp - hit - 1);
    assert.equal(boss.z, 42);
  }
  assert.equal(boss.phase, 'victory');

  const collision = createBoss(20);
  advanceUntil(collision, player, () => collision.phase === 'patrol');
  collision.nextScoutAt = Infinity;
  collision.scouts = [{ lane: 2, z: 0.1, seed: 0 }];
  player.x = LANE_CENTERS[2];
  assert.equal(bossScoutElbow(collision, player, 2), null);
  assert.equal(advanceBoss(collision, step, player), 'scoutCollision');
});

test('transport deploys spaced formations and reserves dodge time for deck cannon fire', () => {
  for (const hp of [5, 3]) {
    const boss = createBoss(20, () => 0.67);
    boss.hp = hp;
    const player = { x: 0 };
    const formations = new Set();
    let salvo = 0;
    for (let i = 0; i < 2400; i++) {
      const strike = boss.carrierStrike;
      const threat = boss.scouts.filter(scout => scout.z >= 0 && scout.z < 10).map(scout => scout.lane);
      if (strike && boss.time >= strike.impactAt - 0.36) threat.push(...strike.lanes);
      const lane = LANE_CENTERS.findIndex((_, lane) => !threat.includes(lane));
      assert.ok(lane >= 0);
      player.x = LANE_CENTERS[lane];
      evadeSpecial(boss,player);
      const event = advanceBoss(boss, step, player);
      if (event === 'scoutWave') {
        assert.ok(boss.wavesThisRound <= 3);
        const group = boss.scouts.filter(scout => scout.z >= 37);
        formations.add(group.length);
        assert.ok(group.every((scout, index) => !index || scout.lane - group[index - 1].lane >= 2));
      }
      if (event === 'carrierWarning') {
        salvo++;
        assert.equal(boss.carrierStrike.lanes.length, hp === 3 ? 3 : 2);
        assert.ok(boss.carrierStrike.impactAt - boss.time > 1);
      }
      assert.ok(!event?.endsWith('Collision'));
    }
    assert.ok(salvo >= 2 && formations.has(2));
    assert.equal(formations.has(3), hp === 3);
  }
});
