export const AUDIO_SOURCES = Object.freeze({
  stage: "/audio/2012 Drill x Lofi Hype.mp3",
  shoot: "/audio/GUNPis-Generate_a_20-second-Elevenlabs.mp3",
  coin: "/audio/UIAlert-Score_increase_sound-Elevenlabs.mp3",
  hit: "/audio/Man_grunting_when_ge_%231-1767163819478.mp3",
  snake: "/audio/Snake_attacking_%233-1767164227281.mp3",
  ninja: "/audio/Ninja_attacking_%233-1767164007149.mp3",
  siren: "/audio/VEHMisc-police_sirens-Elevenlabs.mp3",
});

export class AudioBus {
  constructor() {
    this.muted = false;
    this.unlocked = false;
    this.music = createAudio(AUDIO_SOURCES.stage, 0.22, true);
    this.sounds = new Map(
      Object.entries(AUDIO_SOURCES)
        .filter(([key]) => key !== "stage")
        .map(([key, path]) => [key, createPool(path)])
    );
  }

  unlock() {
    this.unlocked = true;
    if (!this.muted && this.music.paused) this.music.play().catch(() => {});
  }

  play(name, volume = 0.55) {
    if (this.muted || !this.unlocked) return;
    const pool = this.sounds.get(name);
    if (!pool) return;
    const audio = pool.find((item) => item.paused || item.ended) || pool[0];
    audio.currentTime = 0;
    audio.volume = volume;
    audio.play().catch(() => {});
  }

  toggle() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted) {
    this.muted = !!muted;
    this.music.muted = this.muted;
    for (const pool of this.sounds.values()) {
      for (const audio of pool) audio.muted = this.muted;
    }
    if (!this.muted && this.unlocked) this.music.play().catch(() => {});
  }
}

function createAudio(path, volume, loop = false) {
  const audio = new Audio(new URL(path, import.meta.url));
  audio.preload = "auto";
  audio.volume = volume;
  audio.loop = loop;
  return audio;
}

function createPool(path) {
  return Array.from({ length: 4 }, () => createAudio(path, 0.55));
}
