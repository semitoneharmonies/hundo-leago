import { createDailyAudio } from '../../src/features/daily/dailyAuctionSounds.js';

const report = document.querySelector('#report');
const startButton = document.querySelector('#start');
const finishButton = document.querySelector('#finish');
let audio, disconnect, context, recorder, recordingStarted, auctionStarts;
const chunks = [], tones = [], visibility = [];
const elapsed = () => Math.round(performance.now() - recordingStarted);
document.addEventListener('visibilitychange', () => {
  if (recordingStarted) visibility.push({ state: document.visibilityState, elapsedMs: elapsed() });
});

startButton.addEventListener('click', async () => {
  startButton.disabled = true;
  const NativeContext = window.AudioContext || window.webkitAudioContext;
  class CapturedContext {
    constructor() {
      context = new NativeContext();
      const capture = context.createMediaStreamDestination();
      recorder = new MediaRecorder(capture.stream, { mimeType: 'audio/webm;codecs=opus' });
      recorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
      const createGain = context.createGain.bind(context);
      let firstGain = true;
      context.createGain = () => {
        const gain = createGain();
        if (firstGain) {
          firstGain = false;
          const connect = gain.connect.bind(gain);
          gain.connect = (...args) => {
            if (args[0] === context.destination) connect(capture);
            return connect(...args);
          };
        }
        return gain;
      };
      const createOscillator = context.createOscillator.bind(context);
      context.createOscillator = () => {
        const node = createOscillator();
        const start = node.start.bind(node);
        node.start = at => {
          tones.push({ atAudioSeconds: at, scheduledAtMs: elapsed(), frequency: node.frequency.value });
          return start(at);
        };
        return node;
      };
      return context;
    }
  }
  const storage = new Map([['hundo-daily-auctioneer:native-countdown-check', 'off']]);
  recordingStarted = performance.now();
  auctionStarts = Date.now() + 8000;
  audio = createDailyAudio({ userId: 'native-countdown-check', now: () => Date.now(), doc: document,
    browser: { AudioContext: CapturedContext, navigator: window.navigator,
      localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } } });
  audio.observe({ id: 'synthetic-only', joined: true, phase: 'waiting', auctionStartsAt: new Date(auctionStarts).toISOString() }, 'native-countdown-check');
  disconnect = audio.connect();
  await audio.unlock();
  recorder.start();
  visibility.push({ state: document.visibilityState, elapsedMs: elapsed() });
  finishButton.disabled = false;
  report.textContent = 'Recording. Switch to another tab now; return after five bright beeps with a double heartbeat.';
});

finishButton.addEventListener('click', async () => {
  if (Date.now() < auctionStarts + 500) { report.textContent = 'Wait until the countdown has finished.'; return; }
  finishButton.disabled = true;
  await new Promise(resolve => { recorder.addEventListener('stop', resolve, { once: true }); recorder.stop(); });
  const blob = new Blob(chunks, { type: 'audio/webm;codecs=opus' });
  const decoded = await context.decodeAudioData(await blob.arrayBuffer());
  const samples = decoded.getChannelData(0), sampleRate = decoded.sampleRate;
  const windowSize = Math.round(sampleRate * .02), pulses = [];
  let lastLoud = -Infinity, peakAmplitude = 0;
  for (let offset = 0; offset < samples.length; offset += windowSize) {
    let energy = 0;
    for (let index = offset; index < Math.min(offset + windowSize, samples.length); index++) {
      energy += samples[index] ** 2;
      peakAmplitude = Math.max(peakAmplitude, Math.abs(samples[index]));
    }
    const rms = Math.sqrt(energy / windowSize), seconds = offset / sampleRate;
    if (rms > .002) {
      if (seconds - lastLoud > .3) pulses.push({ seconds: Number(seconds.toFixed(2)), peakRms: Number(rms.toFixed(5)) });
      else pulses.at(-1).peakRms = Math.max(pulses.at(-1).peakRms, Number(rms.toFixed(5)));
      lastLoud = seconds;
    }
  }
  const hiddenAt = visibility.find(event => event.state === 'hidden')?.elapsedMs;
  const shownAt = visibility.find(event => event.state === 'visible' && hiddenAt != null && event.elapsedMs > hiddenAt)?.elapsedMs;
  // Count each layered beep/heartbeat as one cue, independently of voice count.
  let previousTone = -Infinity, countdownCuesScheduled = 0;
  for (const tone of [...tones].sort((a, b) => a.atAudioSeconds - b.atAudioSeconds)) {
    if (tone.atAudioSeconds - previousTone > .55) countdownCuesScheduled++;
    previousTone = tone.atAudioSeconds;
  }
  const result = { nativeAudio: true, actualCapturedBytes: blob.size, audioDurationSeconds: decoded.duration,
    visibility, tonesScheduled: tones.length, countdownCuesScheduled, pulses, peakAmplitude,
    countdownCoveredByHiddenTab: hiddenAt < 3000 && shownAt > 8000,
    passed: countdownCuesScheduled === 5 && pulses.length === 5 && peakAmplitude < .95 && hiddenAt < 3000 && shownAt > 8000 };
  report.textContent = JSON.stringify(result, null, 2);
  disconnect();
});
