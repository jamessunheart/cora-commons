let context: AudioContext | null = null;
let master: GainNode | null = null;
let started = false;

function noiseBuffer(audio: AudioContext) {
  const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    last = last * 0.98 + (Math.random() * 2 - 1) * 0.02;
    data[i] = last;
  }
  return buffer;
}

function startGraph(audio: AudioContext, output: GainNode) {
  const low = audio.createOscillator();
  low.type = "sine";
  low.frequency.value = 110;
  const lowGain = audio.createGain();
  lowGain.gain.value = 0.18;
  low.connect(lowGain).connect(output);

  const fifth = audio.createOscillator();
  fifth.type = "sine";
  fifth.frequency.value = 164.8;
  const fifthGain = audio.createGain();
  fifthGain.gain.value = 0.08;
  fifth.connect(fifthGain).connect(output);

  const air = audio.createBufferSource();
  air.buffer = noiseBuffer(audio);
  air.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 480;
  const airGain = audio.createGain();
  airGain.gain.value = 0.35;
  air.connect(filter).connect(airGain).connect(output);

  low.start();
  fifth.start();
  air.start();
}

let shoreNodes: AudioNode[] = [];

export function setShoreAmbience(on: boolean) {
  if (!context || !master) return;
  for (const node of shoreNodes) {
    try {
      if ("stop" in node && typeof node.stop === "function") node.stop();
    } catch {
      // The shore voice may already have stopped.
    }
    node.disconnect();
  }
  shoreNodes = [];
  if (!on) return;

  const wave = context.createOscillator();
  wave.type = "sine";
  wave.frequency.value = 0.18;
  const waveGain = context.createGain();
  waveGain.gain.value = 0.12;
  const wash = context.createBufferSource();
  wash.buffer = noiseBuffer(context);
  wash.loop = true;
  const washFilter = context.createBiquadFilter();
  washFilter.type = "lowpass";
  washFilter.frequency.value = 420;
  const washGain = context.createGain();
  washGain.gain.value = 0.22;
  wave.connect(waveGain).connect(washGain.gain);
  wash.connect(washFilter).connect(washGain).connect(master);
  wave.start();
  wash.start();

  const bird = context.createOscillator();
  bird.type = "triangle";
  bird.frequency.value = 1680;
  const birdGain = context.createGain();
  birdGain.gain.value = 0;
  bird.connect(birdGain).connect(master);
  bird.start();
  const chirp = () => {
    if (!context || !shoreNodes.includes(bird)) return;
    const now = context.currentTime;
    bird.frequency.setValueAtTime(1500 + Math.random() * 500, now);
    birdGain.gain.cancelScheduledValues(now);
    birdGain.gain.setValueAtTime(0, now);
    birdGain.gain.linearRampToValueAtTime(0.03, now + 0.04);
    birdGain.gain.linearRampToValueAtTime(0, now + 0.16);
    window.setTimeout(chirp, 1800 + Math.random() * 2400);
  };
  shoreNodes = [wave, wash, bird, waveGain, washGain, birdGain, washFilter];
  chirp();
}

export async function setAmbientOn(on: boolean) {
  if (typeof window === "undefined") return;
  if (!on) {
    if (master && context) master.gain.setTargetAtTime(0, context.currentTime, 0.25);
    return;
  }
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  context ??= new AudioCtx();
  if (context.state === "suspended") await context.resume();
  if (!master) {
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
  }
  if (!started) {
    startGraph(context, master);
    started = true;
  }
  master.gain.setTargetAtTime(0.045, context.currentTime, 0.4);
}
