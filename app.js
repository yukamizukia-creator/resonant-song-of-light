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

let running = false;
let notes = [];
let particles = [];
let score = 0;
let combo = 0;
let maxCombo = 0;
let startTime = 0;
let duration = 72000;
let audioEnabled = true;
let audioCtx = null;

function showScreen(screen) {
  homeScreen.classList.toggle('active', screen === 'home');
  gameScreen.classList.toggle('active', screen === 'game');
  backButton.textContent = screen === 'game' ? '‹' : '‹';
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * devicePixelRatio;
  canvas.height = rect.height * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}

function makeNotes() {
  notes = [];
  const pattern = [0,2,1,3,0,1,3,2,1,0,3,2,0,2,1,3,2,0,1,3,0,3,1,2,0,1,2,3,1,3,0,2];
  pattern.forEach((lane, i) => {
    notes.push({
      lane,
      time: 1800 + i * 820,
      hit: false,
      el: null,
      pink: i % 7 === 0
    });
  });
}

function startGame() {
  result.classList.remove('show');
  showScreen('game');
  makeNotes();
  score = 0; combo = 0; maxCombo = 0;
  scoreEl.textContent = '000000';
  comboEl.innerHTML = '0 <small>COMBO</small>';
  judgementEl.textContent = 'READY';
  timerEl.textContent = '01:12';
  progressEl.style.width = '0%';
  resizeCanvas();
  running = true;
  startTime = performance.now();
  requestAnimationFrame(loop);
  setTimeout(() => { if (running) tone(196, 0.08, 'sine', 0.025); }, 120);
}

function initAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function tone(freq, length = 0.06, type = 'sine', volume = 0.04) {
  if (!audioEnabled) return;
  initAudio();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + length);
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(); osc.stop(audioCtx.currentTime + length);
}

function loop(now) {
  if (!running) return;
  const elapsed = now - startTime;
  const stage = document.querySelector('.stage');
  const stageRect = stage.getBoundingClientRect();
  const hitY = stageRect.height * 0.91;

  notes.forEach(note => {
    const relative = elapsed - note.time;
    const y = hitY - (1200 - relative) * 0.00062 * stageRect.height;
    if (!note.el && relative > -1300) {
      note.el = document.createElement('div');
      note.el.className = 'note' + (note.pink ? ' pink' : '');
      document.querySelector('.lanes').appendChild(note.el);
    }
    if (note.el && !note.hit) {
      note.el.style.left = `${(note.lane * 25) + 12.5}%`;
      note.el.style.top = `${y}px`;
      if (relative > 180) {
        combo = 0;
        note.hit = true;
        note.el.remove();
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
    maxCombo = Math.max(maxCombo, combo);
    const perfect = smallest < 95;
    score += perfect ? 1000 + combo * 10 : 650 + combo * 5;
    judgementEl.textContent = perfect ? 'PERFECT' : 'GOOD';
    judgementEl.className = perfect ? 'perfect' : 'good';
    scoreEl.textContent = String(score).padStart(6, '0');
    comboEl.innerHTML = `${combo} <small>COMBO</small>`;
    burst(lane, perfect ? '#53e7ff' : '#ffd96a');
    tone(perfect ? 520 + lane * 55 : 260 + lane * 45, 0.07, 'triangle', 0.035);
  } else {
    combo = 0;
    comboEl.innerHTML = '0 <small>COMBO</small>';
    judgementEl.textContent = 'MISS';
    judgementEl.className = '';
  }
}

function burst(lane, color) {
  const rect = canvas.getBoundingClientRect();
  const x = rect.width * ((lane * 25 + 12.5) / 100);
  const y = rect.height * 0.91;
  for (let i = 0; i < 18; i++) {
    const angle = (Math.PI * 2 * i) / 18;
    particles.push({ x, y, vx: Math.cos(angle) * (1 + Math.random()*3), vy: Math.sin(angle)*(1+Math.random()*3)-1, life:1, color });
  }
}

function updateParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.x += p.vx; p.y += p.vy; p.life -= 0.025;
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3 * p.life, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function endGame() {
  running = false;
  notes.forEach(n => { if (n.el) n.el.remove(); });
  document.getElementById('resultScore').textContent = score.toLocaleString();
  document.getElementById('maxCombo').textContent = maxCombo;
  result.classList.add('show');
}

playButton.addEventListener('click', () => { initAudio(); startGame(); });
document.getElementById('retryButton').addEventListener('click', startGame);
document.getElementById('homeButton').addEventListener('click', () => { result.classList.remove('show'); showScreen('home'); });
backButton.addEventListener('click', () => { if (running) running=false; showScreen('home'); });
document.getElementById('soundButton').addEventListener('click', () => {
  audioEnabled = !audioEnabled;
  document.getElementById('soundButton').textContent = audioEnabled ? '♪' : '×';
});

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
