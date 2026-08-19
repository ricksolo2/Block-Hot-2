import { AudioBus } from "./v2/core/AudioBus.js";
import { GameLoop } from "./v2/core/GameLoop.js";
import { Input } from "./v2/core/Input.js";
import { Level } from "./v2/core/Level.js";
import { Game } from "./v2/Game.js";
import { Renderer } from "./v2/render/Renderer.js";
import { SpriteAtlas } from "./v2/spriteAtlas.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
const loading = document.getElementById("loading");
const loadingBar = document.getElementById("load-bar");
const loadingText = document.getElementById("load-text");

boot().catch((error) => {
  console.error("Block Hot 2 failed to boot", error);
  if (loadingBar) loadingBar.style.width = "100%";
  if (loadingText) loadingText.textContent = `LOAD FAILED: ${error.message}`;
});

async function boot() {
  canvas.setAttribute("aria-label", "Block Hot 2 game canvas");
  setLoading(10, "LOADING THE BLOCK");

  const atlas = new SpriteAtlas();
  const [level, background] = await Promise.all([
    Level.load("levels/level1.json"),
    loadImage("assets/background Level 1 (v2).png", "assets/background.png"),
    atlas.load("assets_baked/manifest.json", "assets_baked"),
  ]);
  setLoading(75, "SETTING THE STAGE");

  const input = new Input(window);
  const audio = new AudioBus();
  audio.setMuted(!!window.__blockhot_muted);
  const renderer = new Renderer(canvas, ctx, atlas, background);
  const game = new Game(level, input, audio);
  const loop = new GameLoop(
    (dt) => {
      game.update(dt);
      input.endFrame();
      window.__blockhot_state = game.state;
    },
    () => renderer.render(game)
  );

  window.addEventListener("resize", () => renderer.resize());
  window.addEventListener("pointerdown", () => audio.unlock(), { once: true });
  window.addEventListener("keydown", () => audio.unlock(), { once: true });
  bindAudioButton(audio);

  setLoading(100, "READY");
  await nextPaint();
  if (loading) {
    loading.style.opacity = "0";
    setTimeout(() => { loading.style.display = "none"; }, 350);
  }
  loop.start();
}

async function loadImage(primary, fallback) {
  try {
    return await imageFrom(primary);
  } catch (error) {
    if (!fallback) throw error;
    return imageFrom(fallback);
  }
}

function imageFrom(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    image.src = src;
  });
}

function bindAudioButton(audio) {
  const button = document.getElementById("audio-btn");
  if (!button) return;
  window.__blockhot_setMuted = (muted) => audio.setMuted(muted);
  if (window.__blockhot_updateAudioButton) {
    window.__blockhot_updateAudioButton(audio.muted);
  }
}

function setLoading(percent, message) {
  if (loadingBar) loadingBar.style.width = `${percent}%`;
  if (loadingText) loadingText.textContent = message;
}

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
