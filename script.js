const wheel = document.getElementById("wheel");
const toggleButton = document.getElementById("toggleButton");
const shareButton = document.getElementById("shareButton");
const result = document.getElementById("result");
const app = document.querySelector(".app");
const STORAGE_KEY = "roulette_has_spun_once_v1";

const items = [
  { key: "A", text: "そのまま返金" },
  { key: "B", text: "返金+飲み物まとめ買い（酒×）" },
  { key: "C", text: "返金+ゲーム周辺機器" },
  { key: "D", text: "返金+絶対要らないもの" },
];
const itemAngle = 360 / items.length;

let spinning = false;
let isStopping = false;
let angle = 0;
const spinSpeed = 7.2;
let animationId = null;
let audioContext = null;
let drumIntervalId = null;
let drumMasterGain = null;
let drumAccentCounter = 0;
let drumFadeTimeoutId = null;
let hasSpunOnce = false;

function markAsSpun() {
  hasSpunOnce = true;
  localStorage.setItem(STORAGE_KEY, "1");
  toggleButton.disabled = true;
}

function applySpinLimitState() {
  hasSpunOnce = localStorage.getItem(STORAGE_KEY) === "1";
  if (!hasSpunOnce) return;
  toggleButton.disabled = true;
  toggleButton.textContent = "終了";
  result.textContent = "この端末では既に1回回しました";
}

function animate() {
  angle += spinSpeed;
  wheel.style.transform = `rotate(${angle}deg)`;
  animationId = requestAnimationFrame(animate);
}

function easeOutCubic(t) {
  // E(0)=0, E(1)=1, E'(0)=1, E'(1)=0
  // 減速開始時の速度を回転中と揃えるための補間式
  return t + t * t - t * t * t;
}

function getWinnerIndexFromAngle(finalAngle) {
  const normalizedAngle = ((finalAngle % 360) + 360) % 360;
  const pointerAngleOnWheel = (360 - normalizedAngle) % 360;
  return Math.floor((pointerAngleOnWheel + itemAngle / 2) / itemAngle) % items.length;
}

function ensureAudioContext() {
  if (!audioContext) {
    audioContext = new window.AudioContext();
  }
  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
}

function playDrumHit(time) {
  if (!audioContext || !drumMasterGain) return;

  const noiseBufferSize = Math.floor(audioContext.sampleRate * 0.05);
  const noiseBuffer = audioContext.createBuffer(1, noiseBufferSize, audioContext.sampleRate);
  const channelData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseBufferSize; i += 1) {
    channelData[i] = Math.random() * 2 - 1;
  }

  const noiseSource = audioContext.createBufferSource();
  const noiseFilter = audioContext.createBiquadFilter();
  const hitGain = audioContext.createGain();

  noiseSource.buffer = noiseBuffer;
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.setValueAtTime(180, time);
  noiseFilter.Q.setValueAtTime(0.8, time);

  hitGain.gain.setValueAtTime(0.0001, time);
  hitGain.gain.exponentialRampToValueAtTime(0.78, time + 0.004);
  hitGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);

  noiseSource.connect(noiseFilter);
  noiseFilter.connect(hitGain);
  hitGain.connect(drumMasterGain);

  noiseSource.start(time);
  noiseSource.stop(time + 0.07);
}

function startDrumRoll() {
  ensureAudioContext();
  if (!audioContext || drumIntervalId) return;
  if (drumFadeTimeoutId) {
    clearTimeout(drumFadeTimeoutId);
    drumFadeTimeoutId = null;
  }

  drumMasterGain = audioContext.createGain();
  drumMasterGain.gain.value = 0.34;
  drumMasterGain.connect(audioContext.destination);

  // 連打感のあるドラムロール
  drumIntervalId = window.setInterval(() => {
    const now = audioContext.currentTime;
    playDrumHit(now);
    drumAccentCounter += 1;
    if (drumAccentCounter % 4 === 0) {
      playDrumHit(now + 0.012);
    }
  }, 52);
}

function stopDrumRoll(fadeSeconds = 0.08) {
  if (!audioContext) return;
  if (drumIntervalId) {
    clearInterval(drumIntervalId);
    drumIntervalId = null;
  }
  if (drumMasterGain) {
    const now = audioContext.currentTime;
    const safeFade = Math.max(0.03, fadeSeconds);
    drumMasterGain.gain.cancelScheduledValues(now);
    drumMasterGain.gain.setValueAtTime(drumMasterGain.gain.value || 0.28, now);
    drumMasterGain.gain.exponentialRampToValueAtTime(0.0001, now + safeFade);
    setTimeout(() => {
      if (drumMasterGain) {
        drumMasterGain.disconnect();
        drumMasterGain = null;
      }
    }, (safeFade + 0.03) * 1000);
  }
}

function playStopSound() {
  ensureAudioContext();
  if (!audioContext) return;

  const now = audioContext.currentTime;
  const master = audioContext.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.95, now + 0.03);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
  master.connect(audioContext.destination);

  function playNote(freq, start, duration, type, volume, detune = 0) {
    const oscA = audioContext.createOscillator();
    const oscB = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscA.type = type;
    oscB.type = type;
    oscA.frequency.setValueAtTime(freq, start);
    oscB.frequency.setValueAtTime(freq, start);
    oscA.detune.setValueAtTime(-detune, start);
    oscB.detune.setValueAtTime(detune, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscA.connect(gain);
    oscB.connect(gain);
    gain.connect(master);
    oscA.start(start);
    oscB.start(start);
    oscA.stop(start + duration + 0.03);
    oscB.stop(start + duration + 0.03);
  }

  // 派手な祝福ファンファーレ (Cメジャー上昇 + 和音)
  playNote(523.25, now, 0.24, "square", 0.45, 7); // C5
  playNote(659.25, now + 0.1, 0.24, "square", 0.43, 7); // E5
  playNote(783.99, now + 0.2, 0.3, "sawtooth", 0.41, 9); // G5
  playNote(1046.5, now + 0.34, 0.68, "sawtooth", 0.38, 10); // C6

  // フィニッシュ和音
  playNote(783.99, now + 0.48, 0.72, "triangle", 0.22, 5);
  playNote(987.77, now + 0.48, 0.72, "triangle", 0.2, 5);
  playNote(1174.66, now + 0.48, 0.72, "triangle", 0.18, 5);

  // 低音アクセント
  playNote(130.81, now, 0.55, "sine", 0.3, 0);
  playNote(164.81, now + 0.2, 0.5, "sine", 0.24, 0);
  playNote(196.0, now + 0.42, 0.62, "sine", 0.2, 0);

  // キラキラの追いベル
  const sparkleTimes = [0.52, 0.62, 0.74, 0.86, 0.98, 1.1];
  sparkleTimes.forEach((offset, i) => {
    const freq = [1318.51, 1567.98, 1760.0, 2093.0, 2349.32, 2637.02][i];
    playNote(freq, now + offset, 0.17, "triangle", 0.22, 3);
  });
}

function startSpin() {
  if (spinning || isStopping || hasSpunOnce) return;
  spinning = true;
  wheel.style.transition = "none";
  toggleButton.textContent = "ストップ";
  result.textContent = "回転中...";
  app.classList.add("spinning");
  result.classList.remove("result-hit");
  startDrumRoll();
  animationId = requestAnimationFrame(animate);
}

function stopSpin() {
  if (!spinning || isStopping) return;
  spinning = false;
  isStopping = true;
  cancelAnimationFrame(animationId);
  if (drumFadeTimeoutId) {
    clearTimeout(drumFadeTimeoutId);
    drumFadeTimeoutId = null;
  }

  // ストップ後の回転距離を固定し、押すタイミングで停止位置が変わるようにする
  const totalDelta = 360 * 3 + 180;
  const startAngle = angle;
  const finalAngle = startAngle + totalDelta;
  const winnerIndex = getWinnerIndexFromAngle(finalAngle);
  const frameMs = 1000 / 60;
  const speedDegPerMs = spinSpeed / frameMs;
  const slowdownFactor = 1.85;
  const duration = Math.max(4200, Math.min(7800, (totalDelta / speedDegPerMs) * slowdownFactor));
  const startTime = performance.now();
  const drumFadeLeadMs = 520;
  const drumFadeDurationSec = 0.5;
  const drumFadeStartMs = Math.max(0, duration - drumFadeLeadMs);

  wheel.style.transition = "none";
  toggleButton.disabled = true;

  drumFadeTimeoutId = window.setTimeout(() => {
    stopDrumRoll(drumFadeDurationSec);
    drumFadeTimeoutId = null;
  }, drumFadeStartMs);

  function animateDeceleration(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const easedProgress = easeOutCubic(progress);

    angle = startAngle + totalDelta * easedProgress;
    wheel.style.transform = `rotate(${angle}deg)`;

    if (progress < 1) {
      animationId = requestAnimationFrame(animateDeceleration);
      return;
    }

    isStopping = false;
    toggleButton.disabled = false;
    toggleButton.textContent = "終了";
    result.textContent = `結果: ${items[winnerIndex].key}「${items[winnerIndex].text}」`;
    app.classList.remove("spinning");
    result.classList.add("result-hit");
    setTimeout(() => result.classList.remove("result-hit"), 380);
    playStopSound();
    markAsSpun();
  }

  animationId = requestAnimationFrame(animateDeceleration);
}

toggleButton.addEventListener("click", () => {
  if (spinning) {
    stopSpin();
  } else {
    startSpin();
  }
});

shareButton.addEventListener("click", async () => {
  const shareUrl = window.location.href;
  try {
    await navigator.clipboard.writeText(shareUrl);
    result.textContent = "リンクをコピーしました";
  } catch (_) {
    result.textContent = `共有用リンク: ${shareUrl}`;
  }
});

applySpinLimitState();
