const presets = [
  { id: 'pocket', name: 'Pocket Mono', blurb: 'phone speaker', speed: 1.08, pitch: 1, low: -7, mid: 3, high: 5 },
  { id: 'car', name: 'Car Cabin', blurb: 'warm + punchy', speed: 1, pitch: 0, low: 5, mid: -1, high: 2 },
  { id: 'bookshelf', name: 'Vintage Bookshelf', blurb: 'mid-forward', speed: 0.98, pitch: -1, low: 2, mid: 4, high: -2 },
  { id: 'studio', name: 'Studio Monitors', blurb: 'flat + clean', speed: 1, pitch: 0, low: 0, mid: 0, high: 0 },
  { id: 'club', name: 'Club PA', blurb: 'hype curve', speed: 1.03, pitch: 0, low: 6, mid: -2, high: 4 },
  { id: 'cinema', name: 'Cinema Tower', blurb: 'wide + deep', speed: 0.95, pitch: -2, low: 7, mid: -1, high: 1 }
];

const ui = {
  fileInput: document.getElementById('fileInput'),
  playBtn: document.getElementById('playBtn'),
  pauseBtn: document.getElementById('pauseBtn'),
  stopBtn: document.getElementById('stopBtn'),
  timeline: document.getElementById('timeline'),
  currentTime: document.getElementById('currentTime'),
  duration: document.getElementById('duration'),
  presetGrid: document.getElementById('presetGrid'),
  speed: document.getElementById('speed'),
  speedValue: document.getElementById('speedValue'),
  pitch: document.getElementById('pitch'),
  pitchValue: document.getElementById('pitchValue'),
  lowEq: document.getElementById('lowEq'),
  lowEqValue: document.getElementById('lowEqValue'),
  midEq: document.getElementById('midEq'),
  midEqValue: document.getElementById('midEqValue'),
  highEq: document.getElementById('highEq'),
  highEqValue: document.getElementById('highEqValue')
};

const AudioContextClass = window.AudioContext || window.webkitAudioContext;
if (!AudioContextClass) {
  throw new Error('Web Audio API is not supported in this browser.');
}

const audioCtx = new AudioContextClass();
let source = null;
let buffer = null;
let startTime = 0;
let pausedAt = 0;
let isPlaying = false;
let rafId = null;
let activePreset = null;

const filters = {
  low: audioCtx.createBiquadFilter(),
  mid: audioCtx.createBiquadFilter(),
  high: audioCtx.createBiquadFilter()
};

filters.low.type = 'lowshelf';
filters.low.frequency.value = 250;
filters.mid.type = 'peaking';
filters.mid.frequency.value = 1200;
filters.mid.Q.value = 0.8;
filters.high.type = 'highshelf';
filters.high.frequency.value = 4300;

filters.low.connect(filters.mid);
filters.mid.connect(filters.high);
filters.high.connect(audioCtx.destination);

function formatTime(value) {
  const mins = Math.floor(value / 60).toString().padStart(2, '0');
  const secs = Math.floor(value % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

function getPlaybackRate() {
  const speed = Number(ui.speed.value);
  const semitones = Number(ui.pitch.value);
  return speed * 2 ** (semitones / 12);
}

function updateOutputs() {
  ui.speedValue.textContent = `${Number(ui.speed.value).toFixed(2)}x`;
  ui.pitchValue.textContent = `${Number(ui.pitch.value)} st`;
  ui.lowEqValue.textContent = `${Number(ui.lowEq.value)} dB`;
  ui.midEqValue.textContent = `${Number(ui.midEq.value)} dB`;
  ui.highEqValue.textContent = `${Number(ui.highEq.value)} dB`;
}

function updateEq() {
  filters.low.gain.value = Number(ui.lowEq.value);
  filters.mid.gain.value = Number(ui.midEq.value);
  filters.high.gain.value = Number(ui.highEq.value);
}

function stopSource() {
  if (source) {
    source.onended = null;
    try {
      source.stop();
    } catch {
      // no-op: source may already be stopped
    }
    source.disconnect();
    source = null;
  }
}

function getCurrentPosition() {
  if (!isPlaying) return pausedAt;
  const elapsed = (audioCtx.currentTime - startTime) * getPlaybackRate();
  return Math.min(pausedAt + elapsed, buffer?.duration ?? 0);
}

function startPlayback(offset = pausedAt) {
  if (!buffer) return;
  stopSource();
  source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = getPlaybackRate();
  source.connect(filters.low);
  pausedAt = Math.min(offset, buffer.duration);
  startTime = audioCtx.currentTime;
  source.start(0, pausedAt);
  isPlaying = true;

  source.onended = () => {
    if (!isPlaying) return;
    if (getCurrentPosition() >= buffer.duration - 0.02) {
      isPlaying = false;
      pausedAt = 0;
      ui.timeline.value = 0;
      ui.currentTime.textContent = formatTime(0);
      cancelAnimationFrame(rafId);
    }
  };

  tickTimeline();
}

function tickTimeline() {
  const pos = getCurrentPosition();
  ui.timeline.value = buffer ? (pos / buffer.duration) * 100 : 0;
  ui.currentTime.textContent = formatTime(pos);
  if (isPlaying) {
    rafId = requestAnimationFrame(tickTimeline);
  }
}

function pausePlayback() {
  if (!isPlaying) return;
  pausedAt = getCurrentPosition();
  isPlaying = false;
  stopSource();
  cancelAnimationFrame(rafId);
}

function stopPlayback() {
  isPlaying = false;
  pausedAt = 0;
  stopSource();
  ui.timeline.value = 0;
  ui.currentTime.textContent = formatTime(0);
  cancelAnimationFrame(rafId);
}

function restartIfPlaying() {
  if (!buffer || !isPlaying) return;
  const pos = getCurrentPosition();
  startPlayback(pos);
}

function applyPreset(preset) {
  activePreset = preset.id;
  ui.speed.value = preset.speed;
  ui.pitch.value = preset.pitch;
  ui.lowEq.value = preset.low;
  ui.midEq.value = preset.mid;
  ui.highEq.value = preset.high;
  updateOutputs();
  updateEq();
  [...ui.presetGrid.querySelectorAll('.preset')].forEach((button) => {
    button.classList.toggle('active', button.dataset.presetId === activePreset);
  });
  restartIfPlaying();
}

function renderPresets() {
  const fragment = document.createDocumentFragment();
  presets.forEach((preset) => {
    const button = document.createElement('button');
    button.className = 'preset';
    button.dataset.presetId = preset.id;
    button.innerHTML = `<strong>${preset.name}</strong><span>${preset.blurb}</span>`;
    button.addEventListener('click', () => applyPreset(preset));
    fragment.appendChild(button);
  });
  ui.presetGrid.appendChild(fragment);
}

function setTransportEnabled(enabled) {
  ui.playBtn.disabled = !enabled;
  ui.pauseBtn.disabled = !enabled;
  ui.stopBtn.disabled = !enabled;
  ui.timeline.disabled = !enabled;
}

ui.fileInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const bytes = await file.arrayBuffer();
    buffer = await audioCtx.decodeAudioData(bytes);
    pausedAt = 0;
    ui.duration.textContent = formatTime(buffer.duration);
    ui.currentTime.textContent = formatTime(0);
    ui.timeline.value = 0;
    setTransportEnabled(true);
  } catch (error) {
    console.error('Could not decode selected audio file', error);
    setTransportEnabled(false);
  }
});

async function resumeAndPlay() {
  if (!buffer) return;
  await audioCtx.resume();
  startPlayback(pausedAt);
}

function onTimelineInput() {
  if (!buffer) return;
  const targetTime = (Number(ui.timeline.value) / 100) * buffer.duration;
  pausedAt = targetTime;
  ui.currentTime.textContent = formatTime(targetTime);
  restartIfPlaying();
}

function onRateControlInput() {
  updateOutputs();
  restartIfPlaying();
}

ui.playBtn.addEventListener('click', resumeAndPlay);
ui.pauseBtn.addEventListener('click', pausePlayback);
ui.stopBtn.addEventListener('click', stopPlayback);
ui.timeline.addEventListener('input', onTimelineInput);

['speed', 'pitch'].forEach((id) => {
  ui[id].addEventListener('input', onRateControlInput);
});

['lowEq', 'midEq', 'highEq'].forEach((id) => {
  ui[id].addEventListener('input', () => {
    updateOutputs();
    updateEq();
  });
});

renderPresets();
applyPreset(presets[0]);
updateOutputs();
updateEq();
setTransportEnabled(false);
