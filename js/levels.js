/**
 * Arena coordinates are normalized:
 * x: 0.0 (left) -> 1.0 (right)
 * y: 0.0 (top)  -> 1.0 (bottom)
 * Enemy bases sit near y = 0.09..0.14
 * Player defense line sits at y = 0.85
 * Cannon sits at y = 0.90
 */

function makeBase(x, y, hp, spawnInterval, waveSize, giantEvery = 0) {
  return { x, y, hp, maxHp: hp, spawnInterval, waveSize, giantEvery };
}

function makeGate(x, y, width, op, value, moveRange = 0, moveSpeed = 0, phase = 0) {
  return {
    id: `${Math.round(x * 100)}_${Math.round(y * 100)}_${op}_${value}_${Math.random().toString(36).slice(2, 6)}`,
    x,
    baseX: x,
    y,
    width,
    op, // 'mul' | 'add' | 'sub' | 'div'
    value,
    moveRange,
    moveSpeed,
    phase,
    pulse: 0
  };
}

function makeWall(x, y, width, height) {
  return { x, y, width, height };
}

function makeBoost(x, y, width, height) {
  return { x, y, width, height };
}

const HANDCRAFTED_LEVELS = [
  // Fase 1: Introdução super satisfatória
  () => ({
    boss: false,
    reward: 90,
    bases: [makeBase(0.5, 0.11, 45, 3.6, 4)],
    gates: [
      makeGate(0.32, 0.56, 0.30, 'mul', 2),
      makeGate(0.70, 0.56, 0.28, 'add', 6),
      makeGate(0.50, 0.34, 0.34, 'mul', 2)
    ],
    walls: [],
    boosts: []
  }),

  // Fase 2: Escolha entre portal bom e ruim + portal móvel
  () => ({
    boss: false,
    reward: 110,
    bases: [makeBase(0.5, 0.11, 75, 3.2, 5)],
    gates: [
      makeGate(0.28, 0.62, 0.30, 'mul', 3),
      makeGate(0.72, 0.62, 0.30, 'sub', 4),
      makeGate(0.50, 0.37, 0.30, 'mul', 2, 0.22, 1.35)
    ],
    walls: [],
    boosts: [makeBoost(0.28, 0.48, 0.18, 0.08)]
  }),

  // Fase 3: Duas bases inimigas + parede central
  () => ({
    boss: false,
    reward: 135,
    bases: [
      makeBase(0.28, 0.11, 55, 3.5, 4),
      makeBase(0.72, 0.11, 55, 3.5, 4)
    ],
    gates: [
      makeGate(0.26, 0.60, 0.30, 'mul', 2),
      makeGate(0.74, 0.60, 0.30, 'mul', 2),
      makeGate(0.28, 0.34, 0.28, 'add', 10),
      makeGate(0.72, 0.34, 0.28, 'mul', 2)
    ],
    walls: [makeWall(0.5, 0.46, 0.07, 0.26)],
    boosts: []
  }),

  // Fase 4: Portais cruzando em direções opostas
  () => ({
    boss: false,
    reward: 155,
    bases: [makeBase(0.5, 0.11, 120, 2.9, 6)],
    gates: [
      makeGate(0.50, 0.64, 0.30, 'mul', 3, 0.26, 1.5, 0),
      makeGate(0.50, 0.44, 0.28, 'mul', 2, 0.26, 1.7, Math.PI),
      makeGate(0.22, 0.28, 0.24, 'add', 12),
      makeGate(0.78, 0.28, 0.24, 'sub', 6)
    ],
    walls: [],
    boosts: [makeBoost(0.5, 0.54, 0.2, 0.07)]
  }),

  // Fase 5: BOSS STAGE 1!
  () => ({
    boss: true,
    reward: 280,
    bases: [makeBase(0.5, 0.12, 220, 2.8, 7, 3)],
    gates: [
      makeGate(0.26, 0.64, 0.28, 'mul', 2),
      makeGate(0.74, 0.64, 0.28, 'add', 12),
      makeGate(0.50, 0.44, 0.32, 'mul', 3, 0.24, 1.45),
      makeGate(0.26, 0.28, 0.24, 'mul', 2),
      makeGate(0.74, 0.28, 0.24, 'mul', 2)
    ],
    walls: [
      makeWall(0.18, 0.46, 0.16, 0.04),
      makeWall(0.82, 0.46, 0.16, 0.04)
    ],
    boosts: [makeBoost(0.5, 0.32, 0.22, 0.07)]
  }),

  // Fase 6: Funil de paredes
  () => ({
    boss: false,
    reward: 185,
    bases: [makeBase(0.5, 0.11, 170, 2.7, 7)],
    gates: [
      makeGate(0.50, 0.66, 0.30, 'mul', 3),
      makeGate(0.24, 0.40, 0.26, 'mul', 2),
      makeGate(0.76, 0.40, 0.26, 'mul', 2),
      makeGate(0.50, 0.26, 0.26, 'div', 2)
    ],
    walls: [
      makeWall(0.20, 0.54, 0.22, 0.04),
      makeWall(0.80, 0.54, 0.22, 0.04)
    ],
    boosts: [
      makeBoost(0.24, 0.29, 0.16, 0.07),
      makeBoost(0.76, 0.29, 0.16, 0.07)
    ]
  }),

  // Fase 7: Duas bases assimétricas + portais rápidos
  () => ({
    boss: false,
    reward: 210,
    bases: [
      makeBase(0.25, 0.11, 110, 3.0, 6),
      makeBase(0.75, 0.11, 110, 3.0, 6)
    ],
    gates: [
      makeGate(0.50, 0.65, 0.28, 'mul', 3, 0.28, 1.9),
      makeGate(0.26, 0.43, 0.28, 'mul', 2),
      makeGate(0.74, 0.43, 0.28, 'add', 18),
      makeGate(0.50, 0.27, 0.26, 'mul', 2, 0.22, 1.6, 1.5)
    ],
    walls: [makeWall(0.50, 0.43, 0.07, 0.15)],
    boosts: []
  }),

  // Fase 8: Labirinto de Desvio
  () => ({
    boss: false,
    reward: 235,
    bases: [makeBase(0.5, 0.11, 240, 2.5, 8, 4)],
    gates: [
      makeGate(0.26, 0.66, 0.28, 'add', 15),
      makeGate(0.74, 0.66, 0.28, 'mul', 2),
      makeGate(0.50, 0.46, 0.30, 'mul', 3, 0.22, 1.6),
      makeGate(0.28, 0.28, 0.26, 'mul', 2),
      makeGate(0.72, 0.28, 0.26, 'sub', 10)
    ],
    walls: [
      makeWall(0.32, 0.56, 0.24, 0.04),
      makeWall(0.68, 0.36, 0.24, 0.04)
    ],
    boosts: [makeBoost(0.76, 0.55, 0.16, 0.08)]
  }),

  // Fase 9: Três Bases!
  () => ({
    boss: false,
    reward: 270,
    bases: [
      makeBase(0.20, 0.12, 95, 3.6, 5),
      makeBase(0.50, 0.10, 130, 3.2, 6),
      makeBase(0.80, 0.12, 95, 3.6, 5)
    ],
    gates: [
      makeGate(0.24, 0.62, 0.26, 'mul', 2),
      makeGate(0.76, 0.62, 0.26, 'mul', 2),
      makeGate(0.50, 0.43, 0.30, 'mul', 3, 0.26, 1.7),
      makeGate(0.50, 0.27, 0.28, 'add', 22, 0.24, 1.4, Math.PI)
    ],
    walls: [],
    boosts: [makeBoost(0.5, 0.62, 0.18, 0.08)]
  }),

  // Fase 10: BOSS STAGE 2!
  () => ({
    boss: true,
    reward: 420,
    bases: [
      makeBase(0.50, 0.11, 380, 2.5, 9, 2),
      makeBase(0.20, 0.16, 120, 3.8, 5),
      makeBase(0.80, 0.16, 120, 3.8, 5)
    ],
    gates: [
      makeGate(0.50, 0.67, 0.30, 'mul', 3, 0.25, 1.5),
      makeGate(0.24, 0.48, 0.26, 'mul', 2),
      makeGate(0.76, 0.48, 0.26, 'mul', 2),
      makeGate(0.50, 0.32, 0.28, 'mul', 3, 0.22, 1.9, 1.2)
    ],
    walls: [makeWall(0.50, 0.48, 0.16, 0.04)],
    boosts: [
      makeBoost(0.24, 0.35, 0.16, 0.07),
      makeBoost(0.76, 0.35, 0.16, 0.07)
    ]
  })
];

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function generateLevel(levelNumber) {
  if (levelNumber <= HANDCRAFTED_LEVELS.length) {
    return HANDCRAFTED_LEVELS[levelNumber - 1]();
  }

  const rand = seededRandom(levelNumber * 7919 + 1337);
  const isBoss = levelNumber % 5 === 0;
  const difficulty = 1 + (levelNumber - 10) * 0.18;

  const baseCount = isBoss ? (rand() > 0.4 ? 3 : 1) : (rand() > 0.55 ? 2 : (rand() > 0.78 ? 3 : 1));
  const bases = [];

  if (baseCount === 1) {
    const hp = Math.round((isBoss ? 440 : 260) * difficulty);
    bases.push(makeBase(0.5, 0.11, hp, Math.max(1.85, 2.6 - difficulty * 0.12), Math.round(8 + difficulty * 2), isBoss ? 2 : 3));
  } else if (baseCount === 2) {
    const hp = Math.round(165 * difficulty);
    bases.push(makeBase(0.27, 0.11, hp, Math.max(2.1, 3.0 - difficulty * 0.1), Math.round(6 + difficulty * 1.5), 4));
    bases.push(makeBase(0.73, 0.11, hp, Math.max(2.1, 3.0 - difficulty * 0.1), Math.round(6 + difficulty * 1.5), 4));
  } else {
    const sideHp = Math.round(125 * difficulty);
    const midHp = Math.round((isBoss ? 340 : 185) * difficulty);
    bases.push(makeBase(0.20, 0.14, sideHp, 3.2, Math.round(5 + difficulty), 4));
    bases.push(makeBase(0.50, 0.10, midHp, Math.max(2.0, 2.8 - difficulty * 0.1), Math.round(7 + difficulty * 1.6), isBoss ? 2 : 3));
    bases.push(makeBase(0.80, 0.14, sideHp, 3.2, Math.round(5 + difficulty), 4));
  }

  const gates = [];
  const rows = [0.66, 0.47, 0.30];
  rows.forEach((y, rowIdx) => {
    const moving = rand() > 0.45;
    if (moving) {
      const op = rand() > 0.25 ? 'mul' : 'add';
      const val = op === 'mul' ? (rand() > 0.45 ? 3 : 2) : Math.round(14 + levelNumber * 1.4);
      gates.push(makeGate(0.5, y, 0.28, op, val, 0.24, 1.3 + rand() * 0.9, rand() * Math.PI * 2));
    } else {
      const leftBad = rand() > 0.65 && rowIdx > 0;
      const rightBad = !leftBad && rand() > 0.65 && rowIdx > 0;
      const lOp = leftBad ? (rand() > 0.5 ? 'sub' : 'div') : (rand() > 0.35 ? 'mul' : 'add');
      const rOp = rightBad ? (rand() > 0.5 ? 'sub' : 'div') : (rand() > 0.35 ? 'mul' : 'add');
      const lVal = lOp === 'mul' ? (rand() > 0.5 ? 3 : 2) : lOp === 'add' ? Math.round(12 + levelNumber) : lOp === 'div' ? 2 : Math.round(6 + levelNumber * 0.5);
      const rVal = rOp === 'mul' ? (rand() > 0.5 ? 3 : 2) : rOp === 'add' ? Math.round(12 + levelNumber) : rOp === 'div' ? 2 : Math.round(6 + levelNumber * 0.5);
      gates.push(makeGate(0.26, y, 0.28, lOp, lVal));
      gates.push(makeGate(0.74, y, 0.28, rOp, rVal));
    }
  });

  const walls = [];
  if (rand() > 0.35) {
    walls.push(makeWall(0.5, 0.56, 0.14 + rand() * 0.08, 0.04));
  }
  if (rand() > 0.55) {
    walls.push(makeWall(0.22, 0.38, 0.18, 0.04));
    walls.push(makeWall(0.78, 0.38, 0.18, 0.04));
  }

  const boosts = [];
  if (rand() > 0.4) {
    boosts.push(makeBoost(0.25 + rand() * 0.5, 0.36 + rand() * 0.2, 0.18, 0.07));
  }

  return {
    boss: isBoss,
    reward: Math.round((isBoss ? 320 : 160) + levelNumber * 28),
    bases,
    gates,
    walls,
    boosts
  };
}
