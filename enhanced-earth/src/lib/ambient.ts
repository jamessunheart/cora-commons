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
