import { MobControlGame } from './game.js';
import {
  CANNONS,
  UPGRADES,
  loadSave,
  writeSave,
  getUpgradeCost,
  canAffordAnyUpgrade
} from './storage.js';
import { sound } from './audio.js';

const saveState = loadSave();
sound.setEnabled(saveState.soundEnabled);

// DOM elements
const canvas = document.getElementById('game-canvas');
const hudLevel = document.getElementById('hud-level');
const hudBossBadge = document.getElementById('hud-boss-badge');
const hudCoins = document.getElementById('hud-coins');
const hudBlueCount = document.getElementById('hud-blue-count');
const hudRedCount = document.getElementById('hud-red-count');
const champFill = document.getElementById('champ-fill');
const champPct = document.getElementById('champ-pct');
const startHint = document.getElementById('start-hint');
const champBanner = document.getElementById('champion-banner');
const shopDot = document.getElementById('shop-dot');

const btnShop = document.getElementById('btn-shop');
const btnSound = document.getElementById('btn-sound');
const btnInstallOpen = document.getElementById('btn-install-open');

const resultDialog = document.getElementById('result-dialog');
const resultEmoji = document.getElementById('result-emoji');
const resultTitle = document.getElementById('result-title');
const resultSubtitle = document.getElementById('result-subtitle');
const rewardBase = document.getElementById('reward-base');
const rewardBonusRow = document.getElementById('reward-bonus-row');
const rewardBonus = document.getElementById('reward-bonus');
const rewardTotal = document.getElementById('reward-total');
const btnResultShop = document.getElementById('btn-result-shop');
const btnResultNext = document.getElementById('btn-result-next');

const shopDialog = document.getElementById('shop-dialog');
const shopCoinsVal = document.getElementById('shop-coins-val');
const upgradesList = document.getElementById('upgrades-list');
const cannonsList = document.getElementById('cannons-list');

const installDialog = document.getElementById('install-dialog');
const installNativeWrap = document.getElementById('install-native-wrap');
const btnInstallNow = document.getElementById('btn-install-now');

let deferredInstallPrompt = null;
let lastOutcome = 'won';
let champBannerTimeout = null;

function updateTopHud() {
  hudLevel.textContent = String(saveState.level);
  hudCoins.textContent = String(saveState.coins);
  btnSound.textContent = saveState.soundEnabled ? '🔊' : '🔇';
  shopDot.hidden = !canAffordAnyUpgrade(saveState);
}

function renderShop() {
  shopCoinsVal.textContent = String(saveState.coins);

  // Render upgrades
  upgradesList.innerHTML = '';
  for (const up of UPGRADES) {
    const lvl = saveState.upgrades[up.id] || 1;
    const isMax = lvl >= up.maxLevel;
    const cost = getUpgradeCost(up, lvl);
    const canBuy = !isMax && saveState.coins >= cost;

    const item = document.createElement('div');
    item.className = 'upgrade-item';
    item.innerHTML = `
      <div class="upgrade-info">
        <div class="upgrade-icon">${up.icon}</div>
        <div>
          <div class="upgrade-name">${up.name} <span style="color:#38bdf8">Nv.${lvl}</span></div>
          <div class="upgrade-desc">${up.desc}</div>
        </div>
      </div>
      <button type="button" class="btn ${canBuy ? 'btn-gold' : 'btn-secondary'} upgrade-buy" ${canBuy ? '' : 'disabled'}>
        ${isMax ? 'MÁX' : `🪙 ${cost}`}
      </button>
    `;

    const buyBtn = item.querySelector('button');
    buyBtn.addEventListener('click', () => {
      if (saveState.coins < cost || lvl >= up.maxLevel) return;
      sound.unlock();
      sound.playUpgrade();
      saveState.coins -= cost;
      saveState.upgrades[up.id] = lvl + 1;
      writeSave(saveState);
      game.updateSaveState(saveState);
      updateTopHud();
      renderShop();
    });

    upgradesList.appendChild(item);
  }

  // Render cannons
  cannonsList.innerHTML = '';
  for (const c of CANNONS) {
    const unlocked = saveState.unlockedCannons.includes(c.id);
    const selected = saveState.selectedCannon === c.id;
    const canBuy = !unlocked && saveState.coins >= c.cost;

    const card = document.createElement('div');
    card.className = `cannon-card${selected ? ' selected' : ''}`;
    card.innerHTML = `
      <div class="cannon-top"><span>${c.icon}</span><span>${c.name}</span></div>
      <div class="cannon-desc">${c.desc}</div>
      <button type="button" class="btn ${selected ? 'btn-secondary' : unlocked ? 'btn-primary' : canBuy ? 'btn-gold' : 'btn-secondary'} cannon-btn" ${(!unlocked && !canBuy) || selected ? 'disabled' : ''}>
        ${selected ? 'Equipado' : unlocked ? 'Equipar' : `🪙 ${c.cost}`}
      </button>
    `;

    const btn = card.querySelector('button');
    btn.addEventListener('click', () => {
      sound.unlock();
      if (!unlocked) {
        if (saveState.coins < c.cost) return;
        saveState.coins -= c.cost;
        saveState.unlockedCannons.push(c.id);
        saveState.selectedCannon = c.id;
        sound.playUpgrade();
      } else {
        saveState.selectedCannon = c.id;
        sound.playGate(true);
      }
      writeSave(saveState);
      game.updateSaveState(saveState);
      updateTopHud();
      renderShop();
    });

    cannonsList.appendChild(card);
  }
}

const game = new MobControlGame(canvas, {
  onLevelLoaded(levelData) {
    hudBossBadge.hidden = !levelData.boss;
    startHint.classList.remove('hidden');
    champBanner.hidden = true;
    updateTopHud();
  },
  onStartPlaying() {
    startHint.classList.add('hidden');
  },
  onChampionSpawn() {
    champBanner.hidden = false;
    clearTimeout(champBannerTimeout);
    champBannerTimeout = setTimeout(() => {
      champBanner.hidden = true;
    }, 1500);
  },
  onHudUpdate({ blueCount, redCount, champPct: pct }) {
    hudBlueCount.textContent = String(blueCount);
    hudRedCount.textContent = String(redCount);
    champFill.style.width = `${pct}%`;
    champPct.textContent = `${pct}%`;
  },
  onWin({ baseReward, bonusReward, total }) {
    lastOutcome = 'won';
    saveState.coins += total;
    saveState.level += 1;
    writeSave(saveState);
    updateTopHud();

    resultEmoji.textContent = '🏆';
    resultTitle.textContent = 'VITÓRIA!';
    resultSubtitle.textContent = 'Todas as bases inimigas foram destruídas!';
    rewardBase.textContent = `+${baseReward} 🪙`;
    rewardBonusRow.hidden = false;
    rewardBonus.textContent = `+${bonusReward} 🪙`;
    rewardTotal.textContent = `+${total} 🪙`;
    btnResultNext.textContent = `Fase ${saveState.level} ▶`;
    resultDialog.showModal();
  },
  onLose({ consolation }) {
    lastOutcome = 'lost';
    saveState.coins += consolation;
    writeSave(saveState);
    updateTopHud();

    resultEmoji.textContent = '💥';
    resultTitle.textContent = 'DEFESA ROMPIDA!';
    resultSubtitle.textContent = 'Os inimigos cruzaram sua linha. Melhore o canhão e tente de novo!';
    rewardBase.textContent = `+${consolation} 🪙`;
    rewardBonusRow.hidden = true;
    rewardTotal.textContent = `+${consolation} 🪙`;
    btnResultNext.textContent = 'Tentar Novamente ↻';
    resultDialog.showModal();
  }
});

// Button handlers
btnSound.addEventListener('click', () => {
  sound.unlock();
  saveState.soundEnabled = !saveState.soundEnabled;
  sound.setEnabled(saveState.soundEnabled);
  writeSave(saveState);
  updateTopHud();
});

btnShop.addEventListener('click', () => {
  game.setPaused(true);
  renderShop();
  shopDialog.showModal();
});

shopDialog.addEventListener('close', () => {
  shopDialog.returnValue = '';
  if (resultDialog.open) return;
  game.setPaused(false);
});

btnResultShop.addEventListener('click', () => {
  renderShop();
  shopDialog.showModal();
});

btnResultNext.addEventListener('click', () => {
  resultDialog.close();
  game.loadLevel(saveState);
});

btnInstallOpen.addEventListener('click', () => {
  game.setPaused(true);
  installDialog.showModal();
});

installDialog.addEventListener('close', () => {
  installDialog.returnValue = '';
  game.setPaused(false);
});

// Fallback light dismiss for browsers without closedby="any" (e.g. Safari)
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

// PWA Install prompt handling
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  installNativeWrap.hidden = false;
});

btnInstallNow.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installNativeWrap.hidden = true;
  installDialog.close();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  installNativeWrap.hidden = true;
});

// Register Service Worker for offline play
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Boot game
updateTopHud();
game.loadLevel(saveState);
game.startLoop();
