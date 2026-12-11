const homeScreen = document.getElementById('homeScreen');
const gameScreen = document.getElementById('gameScreen');
const playButton = document.getElementById('playButton');
const backButton = document.getElementById('backButton');
const result = document.getElementById('result');
const lanes = [...document.querySelectorAll('.lane')];
const scoreEl = document.getElementById('score');
const comboEl = document.getElementById('combo');
const judgementEl = document.getElementById('judgement');
const timerEl = document.getElementById('timer');
const progressEl = document.getElementById('progress');
const canvas = document.getElementById('effects');
const ctx = canvas.getContext('2d');
const sectionScreen = document.getElementById('sectionScreen');
const navItems = [...document.querySelectorAll('.nav-item')];

let running = false;
let notes = [];
let particles = [];
let score = 0;
let combo = 0;
let maxCombo = 0;
let startTime = 0;
let duration = 72000;
let bgmEnabled = true;
let seEnabled = true;
let masterVolume = 0.8;
let audioCtx = null;
let masterGain = null;
let bgmTimer = null;
let nextMusicTime = 0;
let musicStep = 0;
let gems = 120;
let selectedUnit = 'luka';
const unitLevels = { luka: 1, noa: 1 };
const missionProgress = { clear: 0, hits: 0, training: 0 };
const claimedMissions = new Set();
let activePage = 'home';
let toastTimer;
let resumeAudioPromise = null;

function showScreen(screen) {
  homeScreen.classList.toggle('active', screen === 'home');
  gameScreen.classList.toggle('active', screen === 'game');
  sectionScreen.classList.toggle('active', ['unit', 'mission', 'menu'].includes(screen));
  sectionScreen.setAttribute('aria-hidden', String(!['unit', 'mission', 'menu'].includes(screen)));
  activePage = screen;
  navItems.forEach(item => item.classList.toggle('active', item.dataset.page === screen));
  backButton.setAttribute('aria-label', screen === 'game' ? 'ホームへ戻る' : 'ライブへ戻る');
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  canvas.width = rect.width * devicePixelRatio;
  canvas.height = rect.height * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}

function makeNotes() {
  notes = [];
  const pattern = [0,2,1,3,0,1,3,2,1,0,3,2,0,2,1,3,2,0,1,3,0,3,1,2,0,1,2,3,1,3,0,2];
  Array.from({ length: 86 }, (_, i) => {
    const lane = pattern[i % pattern.length];
    notes.push({
      lane,
      time: 1500 + i * 820,
      hit: false,
      el: null,
      pink: i % 7 === 0
    });
  });
}

async function startGame() {
  result.classList.remove('show');
  showScreen('game');
  stopMusic();
  makeNotes();
  score = 0; combo = 0; maxCombo = 0;
  particles = [];
  scoreEl.textContent = '000000';
  comboEl.innerHTML = '0 <small>COMBO</small>';
  judgementEl.textContent = 'READY';
  timerEl.textContent = '01:12';
  progressEl.style.width = '0%';
  resizeCanvas();
  const soundReady = await initAudio();
  running = true;
  startTime = performance.now();
  if (bgmEnabled && soundReady) {
    musicStep = 0;
    nextMusicTime = audioCtx.currentTime + 0.05;
    tone(659.25, 0.18, 'sine', 0.18);
    scheduleMusic();
    bgmTimer = window.setInterval(scheduleMusic, 25);
  }
  requestAnimationFrame(loop);
}

async function initAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) {
      showToast('このブラウザはWeb Audioに対応していません');
      return false;
    }
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0;
    masterGain.gain.setTargetAtTime(masterVolume, audioCtx.currentTime, 0.06);
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state !== 'running') {
    if (!resumeAudioPromise) {
      resumeAudioPromise = audioCtx.resume().finally(() => { resumeAudioPromise = null; });
    }
    try {
      await resumeAudioPromise;
    } catch (error) {
      console.error('Unable to resume audio playback:', error);
      showToast('音声を開始できませんでした。もう一度タップしてください');
      return false;
    }
  }
  if (audioCtx.state !== 'running') {
    showToast('音声を再生できません。画面をタップしてもう一度お試しください');
    return false;
  }
  return true;
}

function tone(freq, length = 0.1, type = 'sine', volume = 0.12) {
  if (!seEnabled || !audioCtx || audioCtx.state !== 'running') return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  osc.connect(gain); gain.connect(masterGain);
  osc.start(now); osc.stop(now + length + 0.01);
}

function playScheduledTone(freq, time, length, volume, type = 'sine') {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(volume, time + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(time);
  osc.stop(time + length + 0.02);
}

function scheduleMusic() {
  if (!running || !bgmEnabled || !audioCtx) return;
  const beat = 60 / 112;
  const stepDuration = beat / 2;
  const chordRoots = [196, 146.83, 164.81, 130.81];
  const chordTones = [
    [196, 246.94, 293.66],
    [146.83, 185, 220],
    [164.81, 196, 246.94],
    [130.81, 164.81, 196]
  ];
  const melody = [392, 493.88, 587.33, 493.88, 440, 392, 329.63, 392, 493.88, 587.33, 659.25, 587.33, 493.88, 440, 392, 329.63];
  const horizon = audioCtx.currentTime + 0.12;
  while (nextMusicTime < horizon) {
    const step = musicStep % 64;
    const bar = Math.floor(step / 8) % chordRoots.length;
    if (step % 8 === 0) {
      chordTones[bar].forEach((freq, index) => {
        playScheduledTone(freq, nextMusicTime, beat * 3.7, index === 0 ? 0.065 : 0.045, 'sine');
      });
    }
    if (step % 2 === 0) {
      playScheduledTone(chordRoots[bar] / 2, nextMusicTime, beat * 0.8, 0.2, 'triangle');
    }
    if (step % 4 === 2 || step % 8 === 6) {
      const pitch = melody[Math.floor(step / 2) % melody.length];
      playScheduledTone(pitch, nextMusicTime, beat * 0.42, 0.12, 'triangle');
    }
    if (step % 4 === 0) {
      playScheduledTone(900, nextMusicTime, 0.035, 0.045, 'square');
    }
    musicStep++;
    nextMusicTime += stepDuration;
  }
}

async function startMusic() {
  if (!await initAudio()) return;
  if (!running || !bgmEnabled) return;
  stopMusic();
  musicStep = 0;
  nextMusicTime = audioCtx.currentTime + 0.05;
  scheduleMusic();
  bgmTimer = window.setInterval(scheduleMusic, 25);
}

function stopMusic() {
  if (bgmTimer !== null) window.clearInterval(bgmTimer);
  bgmTimer = null;
}

function loop(now) {
  if (!running) return;
  const elapsed = now - startTime;
  const lanesEl = document.querySelector('.lanes');
  const lanesRect = lanesEl.getBoundingClientRect();
  const hitCenter = lanesRect.height * 0.91 - 26;
  const travelSpeed = hitCenter / 1400;

  notes.forEach(note => {
    const relative = elapsed - note.time;
    if (!note.el && !note.hit && relative > -1400) {
      note.el = document.createElement('div');
      note.el.className = 'note' + (note.pink ? ' pink' : '');
      note.el.setAttribute('aria-hidden', 'true');
      lanesEl.appendChild(note.el);
    }
    if (note.el && !note.hit) {
      note.el.style.left = `${(note.lane * 25) + 12.5}%`;
      note.el.style.top = `${hitCenter + relative * travelSpeed - 15}px`;
      if (relative > 180) {
        combo = 0;
        note.hit = true;
        note.el.remove();
        comboEl.innerHTML = '0 <small>COMBO</small>';
        judgementEl.textContent = 'MISS';
        judgementEl.className = '';
      }
    }
  });

  const progress = Math.min(elapsed / duration, 1);
  progressEl.style.width = `${progress * 100}%`;
  const remaining = Math.max(0, duration - elapsed);
  const seconds = Math.ceil(remaining / 1000);
  timerEl.textContent = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;

  updateParticles();
  if (elapsed >= duration) endGame();
  else requestAnimationFrame(loop);
}

function hitLane(lane) {
  if (!running) return;
  tone(300 + lane * 70, 0.045, 'triangle', 0.055);
  const elapsed = performance.now() - startTime;
  let hitNote = null;
  let smallest = Infinity;
  notes.forEach(note => {
    if (!note.hit && note.lane === lane) {
      const diff = Math.abs(elapsed - note.time);
      if (diff < smallest) { smallest = diff; hitNote = note; }
    }
  });

  lanes[lane].classList.add('active');
  setTimeout(() => lanes[lane].classList.remove('active'), 100);

  if (hitNote && smallest < 180) {
    hitNote.hit = true;
    if (hitNote.el) hitNote.el.remove();
    combo++;
    missionProgress.hits++;
    maxCombo = Math.max(maxCombo, combo);
    const perfect = smallest < 95;
    score += perfect ? 1000 + combo * 10 : 650 + combo * 5;
    judgementEl.textContent = perfect ? 'PERFECT' : 'GOOD';
    judgementEl.className = perfect ? 'perfect' : 'good';
    scoreEl.textContent = String(score).padStart(6, '0');
    comboEl.innerHTML = `${combo} <small>COMBO</small>`;
    burst(lane, perfect ? '#53e7ff' : '#ffd96a');
    tone(perfect ? 660 + lane * 70 : 440 + lane * 50, 0.11, 'sine', 0.14);
  } else {
    combo = 0;
    comboEl.innerHTML = '0 <small>COMBO</small>';
    judgementEl.textContent = 'MISS';
    judgementEl.className = '';
  }
}

function burst(lane, color) {
  const rect = canvas.getBoundingClientRect();
  const laneRect = lanes[lane].getBoundingClientRect();
  const x = laneRect.left - rect.left + laneRect.width / 2;
  const y = laneRect.bottom - rect.top - laneRect.height * 0.09 - 26;
  for (let i = 0; i < 18; i++) {
    const angle = (Math.PI * 2 * i) / 18;
    particles.push({ x, y, vx: Math.cos(angle) * (1 + Math.random()*3), vy: Math.sin(angle)*(1+Math.random()*3)-1, life:1, color });
  }
}

function updateParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.x += p.vx; p.y += p.vy; p.life = Math.max(0, p.life - 0.025);
    if (p.life === 0) return;
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.1, 3 * p.life), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function endGame() {
  running = false;
  stopMusic();
  missionProgress.clear++;
  notes.forEach(n => { if (n.el) n.el.remove(); });
  document.getElementById('resultScore').textContent = score.toLocaleString();
  document.getElementById('maxCombo').textContent = maxCombo;
  result.classList.add('show');
  [523.25, 659.25, 783.99].forEach((frequency, index) => {
    setTimeout(() => tone(frequency, 0.36, 'sine', 0.14), index * 110);
  });
}

function showToast(message) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    document.getElementById('app').appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
}

function renderPage(page) {
  showScreen(page);
  if (page === 'unit') renderUnits();
  if (page === 'mission') renderMissions();
  if (page === 'menu') renderMenu();
}

function renderUnits() {
  const units = [
    { id: 'luka', name: '雨宮 ルカ', title: '蒼光のシンガー', element: '水', icon: '✦', hp: 4200, atk: 1280 },
    { id: 'noa', name: '星野 ノア', title: '星詠みの奏者', element: '光', icon: '◇', hp: 3860, atk: 1390 }
  ];
  sectionScreen.innerHTML = `
    <p class="section-kicker">YOUR PERFORMERS // 02</p>
    <h1 class="section-title">ユニット編成</h1>
    <div class="profile-card"><div class="avatar">♫</div><div class="profile-copy"><strong>共鳴ユニット</strong><span>ライブに参加するメンバーを選択</span></div></div>
    <div class="stat-pills"><div class="stat-pill"><span>編成人数</span><strong>1 / 3</strong></div><div class="stat-pill"><span>所持クリスタル</span><strong>◆ ${gems}</strong></div></div>
    ${units.map(unit => {
      const level = unitLevels[unit.id];
      const selected = selectedUnit === unit.id;
      return `<article class="unit-card ${selected ? 'selected' : ''}">
        <div class="unit-portrait">${unit.icon}</div>
        <div class="unit-copy"><strong>${unit.name}</strong><small>${unit.title} / ${unit.element}属性 / Lv.${level}</small><div class="unit-stats">HP ${unit.hp + (level - 1) * 180}　ATK ${unit.atk + (level - 1) * 65}</div></div>
        <button class="action-button" data-unit="${unit.id}" data-action="${selected ? 'train' : 'select'}">${selected ? '強化 ◆30' : '編成する'}</button>
      </article>`;
    }).join('')}
    <p class="card-caption">強化するとレベルとステータスが上がります。</p>`;
  sectionScreen.querySelectorAll('[data-unit]').forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.unit;
    if (button.dataset.action === 'select') {
      selectedUnit = id;
      renderUnits();
      showToast(`${units.find(unit => unit.id === id).name}を編成しました`);
    } else if (gems >= 30) {
      gems -= 30;
      unitLevels[id]++;
      missionProgress.training++;
      renderUnits();
      showToast('ユニットを強化しました');
    } else {
      showToast('クリスタルが足りません');
    }
  }));
}

function renderMissions() {
  const missions = [
    { id: 'clear', title: 'ライブをクリアしよう', detail: 'ライブを1回最後までプレイ', goal: 1, reward: 100, current: missionProgress.clear },
    { id: 'hits', title: 'リズムに乗ろう', detail: 'ノーツを10回成功させる', goal: 10, reward: 60, current: missionProgress.hits },
    { id: 'training', title: '仲間を育てよう', detail: 'ユニットを1回強化', goal: 1, reward: 40, current: missionProgress.training }
  ];
  sectionScreen.innerHTML = `
    <p class="section-kicker">DAILY OBJECTIVES // 03</p>
    <h1 class="section-title">ミッション</h1>
    <div class="profile-card"><div class="avatar">✧</div><div class="profile-copy"><strong>クリスタル ◆ ${gems}</strong><span>達成したミッションから報酬を受け取れます</span></div></div>
    ${missions.map(mission => {
      const current = Math.min(mission.current, mission.goal);
      const completed = current >= mission.goal;
      const claimed = claimedMissions.has(mission.id);
      return `<article class="mission-card">
        <div><h3>${mission.title}</h3><p>${mission.detail}　${current}/${mission.goal}</p><div class="mission-progress"><i style="width:${current / mission.goal * 100}%"></i></div></div>
        <button class="claim-button" data-claim="${mission.id}" ${!completed || claimed ? 'disabled' : ''}>${claimed ? '受取済' : completed ? '受け取る' : '進行中'}</button>
        <div class="mission-reward"><span>報酬</span><strong>◆ ${mission.reward}</strong></div>
      </article>`;
    }).join('')}`;
  sectionScreen.querySelectorAll('[data-claim]').forEach(button => button.addEventListener('click', () => {
    const mission = missions.find(item => item.id === button.dataset.claim);
    if (!mission || mission.current < mission.goal || claimedMissions.has(mission.id)) return;
    claimedMissions.add(mission.id);
    gems += mission.reward;
    renderMissions();
    showToast(`クリスタルを${mission.reward}個獲得しました`);
  }));
}

function renderMenu() {
  sectionScreen.innerHTML = `
    <p class="section-kicker">SYSTEM // SETTINGS</p>
    <h1 class="section-title">メニュー</h1>
    <div class="profile-card"><div class="avatar">♫</div><div class="profile-copy"><strong>プレイヤー</strong><span>RESONANT ライブテスト版</span></div></div>
    <section class="settings-card">
      <div class="settings-row"><span>バックグラウンド音楽</span><button class="toggle-button ${bgmEnabled ? 'on' : ''}" data-setting="bgm">${bgmEnabled ? 'ON' : 'OFF'}</button></div>
      <div class="settings-row"><span>効果音</span><button class="toggle-button ${seEnabled ? 'on' : ''}" data-setting="se">${seEnabled ? 'ON' : 'OFF'}</button></div>
      <label class="settings-row"><span>音量</span><input class="volume-control" data-setting="volume" type="range" min="0" max="100" value="${Math.round(masterVolume * 100)}"></label>
    </section>
    <section class="settings-card">
      <div class="settings-row"><span>ユニット編成</span><button class="setting-button" data-open="unit">開く</button></div>
      <div class="settings-row"><span>ミッション</span><button class="setting-button" data-open="mission">開く</button></div>
    </section>
    <p class="card-caption">音楽はオリジナルのシンセサウンドをWeb Audioで生成します。</p>`;
  sectionScreen.querySelectorAll('[data-setting="bgm"], [data-setting="se"]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.setting === 'bgm') {
      bgmEnabled = !bgmEnabled;
      if (running) bgmEnabled ? startMusic() : stopMusic();
    } else {
      seEnabled = !seEnabled;
      if (seEnabled) tone(659.25, 0.09, 'sine', 0.035);
    }
    renderMenu();
  }));
  sectionScreen.querySelector('[data-setting="volume"]').addEventListener('input', event => {
    masterVolume = Number(event.target.value) / 100;
    if (masterGain) masterGain.gain.setTargetAtTime(masterVolume, audioCtx.currentTime, 0.04);
  });
  sectionScreen.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => renderPage(button.dataset.open)));
}

playButton.addEventListener('click', startGame);
document.getElementById('retryButton').addEventListener('click', startGame);
document.getElementById('homeButton').addEventListener('click', () => { result.classList.remove('show'); showScreen('home'); });
backButton.addEventListener('click', () => {
  if (running) {
    running = false;
    stopMusic();
    notes.forEach(note => { if (note.el) note.el.remove(); });
  }
  result.classList.remove('show');
  showScreen('home');
});
document.getElementById('soundButton').addEventListener('click', () => {
  const enabled = !(bgmEnabled && seEnabled);
  bgmEnabled = enabled;
  seEnabled = enabled;
  if (running) {
    if (enabled) startMusic();
    else stopMusic();
  }
  document.getElementById('soundButton').textContent = enabled ? '♪' : '×';
  document.getElementById('soundButton').setAttribute('aria-label', enabled ? 'サウンドをオフにする' : 'サウンドをオンにする');
});
navItems.forEach(item => item.addEventListener('click', () => {
  if (running) return;
  const page = item.dataset.page;
  if (page === 'home') {
    result.classList.remove('show');
    showScreen('home');
  } else {
    renderPage(page);
  }
}));

lanes.forEach((lane, index) => {
  lane.addEventListener('pointerdown', event => {
    event.preventDefault();
    hitLane(index);
  });
});
window.addEventListener('keydown', event => {
  const keys = { d:0, f:1, j:2, k:3 };
  if (event.key in keys) hitLane(keys[event.key]);
});
window.addEventListener('resize', resizeCanvas);
