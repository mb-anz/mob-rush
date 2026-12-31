const STORAGE_KEY = 'mob_rush_save_v1';

export const CANNONS = [
  {
    id: 'classic',
    name: 'Clássico',
    icon: '🔵',
    desc: 'Equilibrado e confiável para todas as fases.',
    cost: 0,
    fireRateMult: 1.0,
    shotsPerFire: 1,
    mobHpMult: 1.0,
    mobSpeedMult: 1.0,
    champChargeMult: 1.0,
    color: '#3b82f6'
  },
  {
    id: 'twin',
    name: 'Canhão Duplo',
    icon: '⚡',
    desc: 'Dispara 2 mobs ao mesmo tempo lado a lado!',
    cost: 350,
    fireRateMult: 0.78,
    shotsPerFire: 2,
    mobHpMult: 1.0,
    mobSpeedMult: 1.02,
    champChargeMult: 1.15,
    color: '#06b6d4'
  },
  {
    id: 'rapid',
    name: 'Metralhadora',
    icon: '🔥',
    desc: 'Cadência insana com mobs super velozes.',
    cost: 750,
    fireRateMult: 1.55,
    shotsPerFire: 1,
    mobHpMult: 0.9,
    mobSpeedMult: 1.18,
    champChargeMult: 1.1,
    color: '#f97316'
  },
  {
    id: 'titan',
    name: 'Titã Pesado',
    icon: '👑',
    desc: 'Mobs blindados (2x HP) e Campeão muito mais rápido!',
    cost: 1400,
    fireRateMult: 0.72,
    shotsPerFire: 1,
    mobHpMult: 2.0,
    mobSpeedMult: 0.96,
    champChargeMult: 1.65,
    color: '#a855f7'
  }
];

export const UPGRADES = [
  {
    id: 'fireRate',
    name: 'Cadência de Tiro',
    icon: '🚀',
    desc: 'Dispara mobs mais rápido',
    baseCost: 60,
    costScale: 1.42,
    maxLevel: 20
  },
  {
    id: 'mobPower',
    name: 'Força da Horda',
    icon: '💪',
    desc: 'Mobs e Campeões mais fortes e rápidos',
    baseCost: 80,
    costScale: 1.45,
    maxLevel: 20
  },
  {
    id: 'champion',
    name: 'Carga do Campeão',
    icon: '👑',
    desc: 'Libera Gigantes com mais frequência',
    baseCost: 90,
    costScale: 1.46,
    maxLevel: 15
  }
];

const DEFAULT_STATE = {
  level: 1,
  coins: 50,
  upgrades: {
    fireRate: 1,
    mobPower: 1,
    champion: 1
  },
  unlockedCannons: ['classic'],
  selectedCannon: 'classic',
  soundEnabled: true
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      upgrades: {
        ...DEFAULT_STATE.upgrades,
        ...(parsed.upgrades || {})
      },
      unlockedCannons: Array.isArray(parsed.unlockedCannons) && parsed.unlockedCannons.length
        ? parsed.unlockedCannons
        : ['classic']
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function writeSave(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function getUpgradeCost(upgradeDef, currentLevel) {
  return Math.round(upgradeDef.baseCost * Math.pow(upgradeDef.costScale, currentLevel - 1));
}

export function getSelectedCannon(state) {
  return CANNONS.find((c) => c.id === state.selectedCannon) || CANNONS[0];
}

export function canAffordAnyUpgrade(state) {
  for (const up of UPGRADES) {
    const lvl = state.upgrades[up.id] || 1;
    if (lvl < up.maxLevel && state.coins >= getUpgradeCost(up, lvl)) {
      return true;
    }
  }
  for (const cannon of CANNONS) {
    if (!state.unlockedCannons.includes(cannon.id) && state.coins >= cannon.cost) {
      return true;
    }
  }
  return false;
}
