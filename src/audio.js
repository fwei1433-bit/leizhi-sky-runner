import { CRASH_DIVE_TIME } from './config.js';

const MUSIC_LEVEL = 0.11;
const CRASH_MUSIC_FADE_MS = 220;
const ELBOW_CUE_TIME = 0.92;
const ELBOW_FADE_TIME = 0.036;
// Cue points in the supplied recording, measured after decoding.
const FALL_START = 0.028;
const FALL_END = 1.44;
const IMPACT_START = 1.768;
const IMPACT_SOUND_TIME = 0.74;

export function createAudio(dom) {
  const music = document.getElementById('flightMusic');
  const cruiseTrack = music.getAttribute('src');
  let theme = 'cruise';
  const loadAudio = url => fetch(url)
    .then(response => response.ok ? response.arrayBuffer() : null)
    .catch(() => null);
  const crashUrl = document.getElementById('crashEffect').src;
  const elbowClips = document.getElementById('elbowClips').content.querySelectorAll('audio');
  const firstElbow = loadAudio(elbowClips[0].getAttribute('src'));
  const elbowBuffers = [];
  let activeElbow = null;
  let musicVolume = MUSIC_LEVEL;
  music.volume = musicVolume;
  let musicGain = null;
  let fadeFrame = 0;
  let crashBuffer = null;
  let crashSource = null;
  let rotorBuffer, rotorSource, lastRotorRate = -1;

  function loadElbowBuffers(ac) {
    let next = 0;
    async function worker() {
      while (next < elbowClips.length) {
        const index = next++;
        const data = await (index === 0 ? firstElbow : loadAudio(elbowClips[index].getAttribute('src')));
        if (!data) continue;
        try { elbowBuffers.push(await ac.decodeAudioData(data)); } catch (_) {}
      }
    }
    for (let i = 0; i < 4; i++) worker();
  }

  function startRotor() {
    if (!sound.ready || rotorSource) return;
    const ac = sound.ac;
    if (!rotorBuffer) {
      const length = Math.round(ac.sampleRate);
      rotorBuffer = ac.createBuffer(1,length,ac.sampleRate);
      const channel = rotorBuffer.getChannelData(0), noise = sound.noiseBuf.getChannelData(0);
      // Seventeen blade passes in an integer-length loop, each with a short pressure transient.
      for (let i=0;i<length;i++) {
        const t=i/length, phase=(17*t)%1, pulse=Math.exp(-phase*6.2);
        channel[i] = pulse*(0.032*Math.sin(2*Math.PI*68*t)+0.012*Math.sin(2*Math.PI*119*t)+0.006*noise[i]);
      }
    }
    rotorSource=ac.createBufferSource(); rotorSource.buffer=rotorBuffer; rotorSource.loop=true;
    rotorSource.connect(sound.effectsGain);
    rotorSource.playbackRate.value=0.8; lastRotorRate=-1;
    rotorSource.start();
  }

  function stopRotor() {
    if (!rotorSource) return;
    rotorSource.stop(); rotorSource.disconnect(); rotorSource=null;
  }

  function stopElbow() {
    if (!activeElbow) return;
    const { source, gain } = activeElbow;
    activeElbow = null;
    const now = sound.ac.currentTime;
    if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(now);
    else gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.004);
    source.stop(now + 0.019);
  }

  const sound = {
    ac: null,
    master: null,
    effectsGain: null,
    muted: false,
    noiseBuf: null,
    ready: false,

    init() {
      if (this.ready) {
        if (this.ac && this.ac.state === 'suspended') this.ac.resume().catch(() => {});
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ac = new AC();
        this.master = this.ac.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ac.destination);
        this.effectsGain = this.ac.createGain();
        this.effectsGain.gain.value = dom.effectsLevel.valueAsNumber / 10;
        this.effectsGain.connect(this.master);
        this.ready = true;
        this.makeNoise();
        loadAudio(crashUrl)
          .then(data => data && this.ac.decodeAudioData(data))
          .then(buffer => { crashBuffer = buffer; })
          .catch(() => {});
        loadElbowBuffers(this.ac);
        try {
          const gain = this.ac.createGain();
          gain.gain.value = MUSIC_LEVEL * dom.musicLevel.valueAsNumber / 10;
          this.ac.createMediaElementSource(music).connect(gain);
          gain.connect(this.master);
          musicGain = gain;
          musicVolume = 1;
          music.volume = musicVolume;
        } catch (_) {
          // Browsers without a media-element source can still play at low volume.
        }
      } catch (_) {
        this.ready = false;
      }
    },

    makeNoise() {
      if (!this.ac) return;
      const len = Math.floor(this.ac.sampleRate * 1.2);
      const buf = this.ac.createBuffer(1, len, this.ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    },

    setMuted(muted) {
      this.muted = muted;
      music.muted = muted;
      if (this.master && this.ac) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ac.currentTime, 0.03);
      }
      try { localStorage.setItem('skyRunnerMuted', muted ? '1' : '0'); } catch (_) {}
      updateMuteButton();
    },

    playMusic(newFlight = false) {
      if (newFlight) {
        this.pauseMusic(true);
        this.stopCrashEffect();
        if (theme !== 'cruise') {
          music.src = cruiseTrack;
          theme = 'cruise';
        }
      }
      this.init();
      music.muted = this.muted;
      startRotor();
      music.play().catch(() => {});
    },

    playBossMusic(kind) {
      this.pauseMusic(true);
      this.stopCrashEffect();
      if (theme !== kind) music.src = music.dataset[kind];
      theme = kind;
      this.playMusic();
    },

    rotorSpeed(speed) {
      const rate = Math.min(1.48, Math.max(0.36, speed / 37));
      if (!rotorSource || Math.abs(rate-lastRotorRate)<0.018) return;
      lastRotorRate=rate;
      rotorSource.playbackRate.setTargetAtTime(rate,this.ac.currentTime,0.1);
    },

    pauseMusic(reset = false) {
      stopRotor();
      stopElbow();
      cancelAnimationFrame(fadeFrame);
      fadeFrame = 0;
      music.pause();
      music.volume = musicVolume;
      if (reset && music.currentTime > 0) music.currentTime = 0;
    },

    tone(freq, dur, type = 'sine', vol = 0.06, slide = 0, delay = 0, hold = 0) {
      if (!this.ready || this.muted) return;
      try {
        const t0 = this.ac.currentTime + delay;
        const osc = this.ac.createOscillator();
        const gain = this.ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, freq), t0);
        if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
        gain.gain.setValueAtTime(0.0001, t0);
        const peak = Math.max(0.0002, vol);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
        if (hold > 0) gain.gain.setValueAtTime(peak, t0 + 0.012 + hold);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(this.effectsGain);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
      } catch (_) {}
    },

    noise(dur, vol = 0.08, freq = 900, type = 'lowpass', delay = 0) {
      if (!this.ready || this.muted || !this.noiseBuf) return;
      try {
        const t0 = this.ac.currentTime + delay;
        const src = this.ac.createBufferSource();
        src.buffer = this.noiseBuf;
        const filter = this.ac.createBiquadFilter();
        filter.type = type;
        filter.frequency.setValueAtTime(freq, t0);
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.3), t0 + dur);
        const gain = this.ac.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.effectsGain);
        src.start(t0);
        src.stop(t0 + dur + 0.04);
      } catch (_) {}
    },

    jump() {
      this.tone(330, 0.14, 'sine', 0.055, 250);
      this.tone(580, 0.09, 'triangle', 0.025, 180, 0.035);
    },
    lane() {
      this.tone(300, 0.055, 'sine', 0.017, 90);
    },
    crashFall() {
      stopRotor();
      stopElbow();
      if (!music.paused) {
        const start = performance.now();
        const initialVolume = music.volume;
        const fade = now => {
          const remaining = 1 - Math.min(1, Math.max(0, now - start) / CRASH_MUSIC_FADE_MS);
          if (remaining <= 0) {
            this.pauseMusic();
            return;
          }
          music.volume = initialVolume * remaining ** 2;
          fadeFrame = requestAnimationFrame(fade);
        };
        fadeFrame = requestAnimationFrame(fade);
      }
      playCrashPart(FALL_START, FALL_END, CRASH_DIVE_TIME);
    },

    crashImpact() {
      if (crashBuffer) playCrashPart(IMPACT_START, crashBuffer.duration, IMPACT_SOUND_TIME);
      this.tone(95, 0.50, 'sine', 0.16, -66);
      this.noise(0.31, 0.07, 1800, 'bandpass', 0.07);
      this.tone(714, 0.18, 'triangle', 0.033, -235, 0.34);
      this.tone(463, 0.15, 'triangle', 0.024, -112, 0.53);
    },

    stopCrashEffect() {
      if (!crashSource) return;
      crashSource.stop();
      crashSource = null;
    },

    hit() {
      this.noise(0.24, 0.12, 660, 'bandpass');
      this.tone(145, 0.25, 'sawtooth', 0.065, -75);
    },
    defense() {
      this.tone(380, 0.18, 'sine', 0.075, 380);
    },
    thunder() {
      this.noise(0.62, 0.2, 640, 'lowpass');
      this.tone(90, 0.55, 'sawtooth', 0.09, -50);
      this.tone(1450, 0.11, 'square', 0.035, -700);
    },
    lightningWarning(progress) {
      this.tone(750 + 390 * progress, 0.078, 'square', 0.025 + 0.026 * progress, 38);
    },
    heal() {
      this.tone(520, 0.16, 'sine', 0.04, 140);
      this.tone(780, 0.22, 'sine', 0.035, 120, 0.11);
      this.tone(1040, 0.25, 'triangle', 0.025, 70, 0.22);
    },
    start() {
      this.tone(220, 0.22, 'sine', 0.04, 200);
      this.tone(440, 0.28, 'sine', 0.032, 260, 0.08);
      this.tone(660, 0.34, 'triangle', 0.025, 180, 0.16);
    },
    gameover() {
      this.tone(300, 0.45, 'triangle', 0.035, -180);
      this.tone(190, 0.65, 'sine', 0.03, -100, 0.1);
    },
    coin() {
      this.tone(1180, 0.07, 'triangle', 0.025, 180);
      this.tone(1720, 0.08, 'sine', 0.018, 140, 0.035);
    },
    pickup() {
      this.tone(660, 0.14, 'triangle', 0.04, 220);
      this.tone(990, 0.2, 'sine', 0.028, 260, 0.07);
    },
    shieldBreak() {
      this.noise(0.3, 0.12, 2400, 'highpass');
      this.tone(920, 0.28, 'triangle', 0.04, -300);
      this.tone(460, 0.2, 'sine', 0.035, -150);
    },
    elbow() {
      if (!this.ready || this.muted) return;
      stopElbow();
      if (!elbowBuffers.length) {
        this.noise(0.09, 0.055, 620, 'bandpass');
        return;
      }
      const source = this.ac.createBufferSource();
      const gain = this.ac.createGain();
      source.buffer = elbowBuffers[Math.floor(Math.random() * elbowBuffers.length)];
      const now = this.ac.currentTime;
      const duration = Math.min(source.buffer.duration, ELBOW_CUE_TIME);
      const end = now + duration;
      gain.gain.setValueAtTime(1, end - Math.min(duration, ELBOW_FADE_TIME));
      gain.gain.linearRampToValueAtTime(0, end);
      source.connect(gain);
      gain.connect(this.effectsGain);
      activeElbow = { source, gain };
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (activeElbow?.source === source) activeElbow = null;
      };
      source.start(now, 0, duration);
    },
    boost() {
      this.noise(0.75, 0.15, 1600, 'bandpass');
      this.tone(150, 0.7, 'sawtooth', 0.08, 440);
      this.tone(420, 0.55, 'triangle', 0.04, 380, 0.08);
    },
    boostLand() {
      this.noise(0.7, 0.2, 580, 'lowpass');
      this.tone(74, 0.55, 'sawtooth', 0.1, -40);
      this.tone(190, 0.35, 'triangle', 0.035, -80);
    },
    takeoff() {
      this.noise(0.9, 0.11, 900, 'bandpass');
      this.tone(130, 0.85, 'sawtooth', 0.055, 250);
      this.tone(300, 0.6, 'triangle', 0.035, 260, 0.15);
    }
  };

  function playCrashPart(start, end, duration) {
    sound.stopCrashEffect();
    if (!crashBuffer || sound.muted) return;
    const now = sound.ac.currentTime;
    const source = sound.ac.createBufferSource();
    source.buffer = crashBuffer;
    source.playbackRate.value = (end - start) / duration;
    const gain = sound.ac.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.85, now + 0.006);
    gain.gain.setValueAtTime(0.85, now + duration - 0.025);
    gain.gain.linearRampToValueAtTime(0, now + duration);
    source.connect(gain);
    gain.connect(sound.effectsGain);
    source.onended = () => { if (crashSource === source) crashSource = null; };
    crashSource = source;
    source.start(now, start, end - start);
  }

  window.addEventListener('pagehide', () => {
    sound.pauseMusic();
    sound.stopCrashEffect();
  });

  function bindVolume(input, output, key, apply) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null && /^(?:[0-9]|10)$/.test(raw)) input.value = raw;
    } catch (_) {}
    const update = () => {
      output.value = input.value;
      apply(input.valueAsNumber / 10);
    };
    input.addEventListener('input', () => {
      update();
      try { localStorage.setItem(key, input.value); } catch (_) {}
    });
    update();
  }

  bindVolume(dom.musicLevel, dom.musicValue, 'skyRunnerMusicLevel', level => {
    if (musicGain) {
      musicGain.gain.setTargetAtTime(MUSIC_LEVEL * level, sound.ac.currentTime, 0.02);
    } else {
      musicVolume = MUSIC_LEVEL * level;
      music.volume = musicVolume;
    }
  });
  bindVolume(dom.effectsLevel, dom.effectsValue, 'skyRunnerEffectsLevel', level => {
    sound.effectsGain?.gain.setTargetAtTime(level, sound.ac.currentTime, 0.02);
  });

  function updateMuteButton() {
    const muted = sound.muted;
    dom.muteBtn.setAttribute('aria-label', muted ? '打开声音' : '静音');
    dom.muteBtn.title = muted ? '打开声音 (M)' : '静音 (M)';
    dom.mutePaths.forEach(p => { p.style.display = muted ? 'none' : ''; });
    if (dom.muteSlash) dom.muteSlash.style.display = muted ? '' : 'none';
  }

  function toggleMute() {
    sound.init();
    sound.setMuted(!sound.muted);
  }

  return { sound, updateMuteButton, toggleMute };
}
