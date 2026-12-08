import * as Tone from "tone";
import type { BeatPatternSpec, CompositionSpec } from "../types/music";

let activePolySynth: Tone.PolySynth | null = null;
let activeBassSynth: Tone.MonoSynth | null = null;
let activeKick: Tone.MembraneSynth | null = null;
let activeSnare: Tone.NoiseSynth | null = null;
let activeHat: Tone.MetalSynth | null = null;
let activePerc: Tone.MembraneSynth | null = null;
let activeReverb: Tone.Reverb | null = null;
let activeTimeoutIds: number[] = [];
let activeBeatTimer: number | null = null;

function ensureToneNodes() {
  if (!activeReverb) {
    activeReverb = new Tone.Reverb({ decay: 2.2, wet: 0.24 }).toDestination();
  }
  if (!activePolySynth) {
    activePolySynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 0.02, decay: 0.35, sustain: 0.4, release: 0.9 },
    }).connect(activeReverb);
    activePolySynth.volume.value = -6;
  }
  if (!activeBassSynth) {
    activeBassSynth = new Tone.MonoSynth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.01, decay: 0.35, sustain: 0.25, release: 0.4 },
    }).toDestination();
    activeBassSynth.volume.value = -5;
  }
  if (!activeKick) {
    activeKick = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 6,
      envelope: { attack: 0.004, decay: 0.35, sustain: 0.01, release: 0.2 },
    }).toDestination();
    activeKick.volume.value = -4;
  }
  if (!activeSnare) {
    activeSnare = new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.002, decay: 0.16, sustain: 0 },
    }).toDestination();
    activeSnare.volume.value = -9;
  }
  if (!activeHat) {
    activeHat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.06, release: 0.03 },
      harmonicity: 5.1,
      modulationIndex: 32,
      resonance: 4200,
      octaves: 1.5,
    }).toDestination();
    activeHat.volume.value = -16;
  }
  if (!activePerc) {
    activePerc = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 3,
      envelope: { attack: 0.003, decay: 0.12, sustain: 0, release: 0.08 },
    }).toDestination();
    activePerc.volume.value = -8;
  }
}

function configureSynthForInstrument(instrument: string) {
  ensureToneNodes();
  if (!activePolySynth) return;
  const lower = instrument.toLowerCase();
  if (lower.includes("violin") || lower.includes("cello")) {
    activePolySynth.set({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.12, decay: 0.2, sustain: 0.72, release: 0.7 },
    });
  } else if (lower.includes("flute")) {
    activePolySynth.set({
      oscillator: { type: "sine" },
      envelope: { attack: 0.07, decay: 0.12, sustain: 0.78, release: 0.45 },
    });
  } else if (lower.includes("sax")) {
    activePolySynth.set({
      oscillator: { type: "square" },
      envelope: { attack: 0.05, decay: 0.18, sustain: 0.65, release: 0.35 },
    });
  } else if (lower.includes("sitar") || lower.includes("electric guitar")) {
    activePolySynth.set({
      oscillator: { type: "fatsawtooth" },
      envelope: { attack: 0.008, decay: 0.42, sustain: 0.18, release: 0.55 },
    });
  } else if (lower.includes("acoustic guitar")) {
    activePolySynth.set({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.006, decay: 0.36, sustain: 0.12, release: 0.48 },
    });
  } else if (lower.includes("synth")) {
    activePolySynth.set({
      oscillator: { type: "fatsquare" },
      envelope: { attack: 0.02, decay: 0.25, sustain: 0.55, release: 0.65 },
    });
  } else {
    activePolySynth.set({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.015, decay: 0.45, sustain: 0.3, release: 0.9 },
    });
  }
}

export function stopAllBrowserSynth(): void {
  for (const id of activeTimeoutIds) {
    window.clearTimeout(id);
  }
  activeTimeoutIds = [];
  if (activeBeatTimer !== null) {
    window.clearInterval(activeBeatTimer);
    activeBeatTimer = null;
  }
  try {
    activePolySynth?.releaseAll();
  } catch {
    // ignore
  }
}

export async function playVirtualInstrumentNote(
  instrument: string,
  noteOrDrum: string,
  durationSec = 0.45,
  velocity = 0.85
): Promise<void> {
  await Tone.start();
  ensureToneNodes();
  const lower = instrument.toLowerCase();

  if (lower.includes("drum") || lower.includes("tabla") || lower.includes("percussion")) {
    const key = noteOrDrum.toLowerCase();
    if (key.includes("kick") || key.includes("baya") || key.includes("dhaa") || key === "c3") {
      activeKick?.triggerAttackRelease("C1", "8n", undefined, velocity);
    } else if (key.includes("snare") || key.includes("naa") || key === "d3") {
      activeSnare?.triggerAttackRelease("16n", undefined, velocity);
    } else if (key.includes("hat") || key.includes("tin") || key === "e3") {
      activeHat?.triggerAttackRelease("32n", Tone.now(), velocity * 0.7);
    } else if (key.includes("clap") || key.includes("taa") || key === "f3") {
      activeSnare?.triggerAttackRelease("16n", undefined, velocity * 0.85);
      activePerc?.triggerAttackRelease("G4", "32n", undefined, velocity * 0.6);
    } else {
      activePerc?.triggerAttackRelease(noteOrDrum.match(/^[A-G][#b]?\d$/i) ? noteOrDrum : "G3", "16n", undefined, velocity);
    }
    return;
  }

  if (lower.includes("bass")) {
    activeBassSynth?.triggerAttackRelease(noteOrDrum, durationSec, undefined, velocity);
    return;
  }

  configureSynthForInstrument(instrument);
  activePolySynth?.triggerAttackRelease(noteOrDrum, durationSec, undefined, velocity);
}

export async function playCompositionInBrowser(
  spec: CompositionSpec,
  onStepChange?: (beat: number) => void,
  onEnd?: () => void
): Promise<void> {
  stopAllBrowserSynth();
  await Tone.start();
  configureSynthForInstrument(spec.instrument || "Piano");

  const secPerBeat = 60 / Math.max(50, Math.min(200, spec.bpm || 108));
  const now = Tone.now() + 0.06;

  let maxEnd = 0;
  for (const n of spec.melodyNotes || []) {
    const t = Math.max(0, Number(n.time) || 0) * secPerBeat;
    const d = Math.max(0.12, (Number(n.duration) || 0.5) * secPerBeat);
    maxEnd = Math.max(maxEnd, t + d);
    try {
      activePolySynth?.triggerAttackRelease(n.pitch, d, now + t, n.velocity ?? 0.8);
    } catch {
      // skip invalid note string
    }
  }
  for (const n of spec.chordNotes || []) {
    const t = Math.max(0, Number(n.time) || 0) * secPerBeat;
    const d = Math.max(0.2, (Number(n.duration) || 1) * secPerBeat);
    maxEnd = Math.max(maxEnd, t + d);
    try {
      activePolySynth?.triggerAttackRelease(n.pitch, d, now + t, (n.velocity ?? 0.55) * 0.55);
    } catch {
      // skip
    }
  }
  for (const n of spec.bassNotes || []) {
    const t = Math.max(0, Number(n.time) || 0) * secPerBeat;
    const d = Math.max(0.18, (Number(n.duration) || 0.8) * secPerBeat);
    maxEnd = Math.max(maxEnd, t + d);
    try {
      activeBassSynth?.triggerAttackRelease(n.pitch, d, now + t, n.velocity ?? 0.78);
    } catch {
      // skip
    }
  }

  const totalBeats = Math.max(8, Math.ceil(maxEnd / secPerBeat));
  if (onStepChange) {
    for (let b = 0; b <= totalBeats; b++) {
      const id = window.setTimeout(() => onStepChange(b), Math.round(b * secPerBeat * 1000));
      activeTimeoutIds.push(id);
    }
  }
  const endId = window.setTimeout(() => {
    onStepChange?.(-1);
    onEnd?.();
  }, Math.round((maxEnd + 0.4) * 1000));
  activeTimeoutIds.push(endId);
}

export async function startBeatSequencerLoop(
  getPattern: () => BeatPatternSpec,
  onStep: (step: number) => void
): Promise<void> {
  stopAllBrowserSynth();
  await Tone.start();
  ensureToneNodes();

  let step = 0;
  const triggerCurrentStep = () => {
    const pat = getPattern();
    const s = step % 16;
    onStep(s);
    if (pat.tracks.kick.includes(s)) activeKick?.triggerAttackRelease("C1", "8n", undefined, 0.95);
    if (pat.tracks.snare.includes(s)) activeSnare?.triggerAttackRelease("16n", undefined, 0.82);
    if (pat.tracks.clap.includes(s)) {
      activeSnare?.triggerAttackRelease("32n", undefined, 0.7);
      activePerc?.triggerAttackRelease("A4", "32n", undefined, 0.45);
    }
    if (pat.tracks.hihat.includes(s)) activeHat?.triggerAttackRelease("64n", Tone.now(), 0.45);
    if (pat.tracks.openHat.includes(s)) activeHat?.triggerAttackRelease("8n", Tone.now(), 0.55);
    if (pat.tracks.perc.includes(s)) activePerc?.triggerAttackRelease("E3", "16n", undefined, 0.7);
    const b808 = pat.tracks.bass808.find((x) => x.step === s);
    if (b808) {
      const note = Tone.Frequency(b808.midi, "midi").toNote();
      activeBassSynth?.triggerAttackRelease(note, "4n", undefined, b808.velocity || 0.9);
    }
    step = (step + 1) % 16;
  };

  triggerCurrentStep();
  const bpm = Math.max(60, Math.min(185, getPattern().bpm || 124));
  const stepMs = Math.round((60 / bpm / 4) * 1000);
  activeBeatTimer = window.setInterval(triggerCurrentStep, stepMs);
}
