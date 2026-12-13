/**
 * Browser-safe loader & hit-flash silhouette cache for the 21 extracted 16-bit world assets.
 * Gracefully returns null during SSR, Node/Vitest headless tests, or initial ~50ms network load.
 */

export type WorldBgId = 'village-sky' | 'dragon-cavern' | 'royal-citadel' | 'mid-hills';
export type WorldPropId = 'oak-tree' | 'cottage' | 'portal-arch' | 'throne-statue';
export type WorldActorId =
  | 'teacher'
  | 'knight-1'
  | 'knight-2'
  | 'knight-3'
  | 'knight-4'
  | 'knight-5'
  | 'knight-6';
export type WorldMonsterId =
  | 'chalk-golem'
  | 'castle-goblin'
  | 'friendly-slime'
  | 'present-simple-dragon'
  | 'present-continuous-wizard'
  | 'royal-boss';

const ASSET_PATHS: Record<string, string> = {
  'bg:village-sky': '/world/bg/village-sky.png',
  'bg:dragon-cavern': '/world/bg/dragon-cavern.png',
  'bg:royal-citadel': '/world/bg/royal-citadel.png',
  'bg:mid-hills': '/world/bg/mid-hills.png',

  'prop:oak-tree': '/world/props/oak-tree.png',
  'prop:cottage': '/world/props/cottage.png',
  'prop:portal-arch': '/world/props/portal-arch.png',
  'prop:throne-statue': '/world/props/throne-statue.png',

  'actor:teacher': '/world/actors/teacher.png',
  'actor:knight-1': '/world/actors/knight-1.png',
  'actor:knight-2': '/world/actors/knight-2.png',
  'actor:knight-3': '/world/actors/knight-3.png',
  'actor:knight-4': '/world/actors/knight-4.png',
  'actor:knight-5': '/world/actors/knight-5.png',
  'actor:knight-6': '/world/actors/knight-6.png',

  'monster:chalk-golem': '/world/monsters/chalk-golem.png',
  'monster:castle-goblin': '/world/monsters/castle-goblin.png',
  'monster:friendly-slime': '/world/monsters/friendly-slime.png',
  'monster:present-simple-dragon': '/world/monsters/present-simple-dragon.png',
  'monster:present-continuous-wizard': '/world/monsters/present-continuous-wizard.png',
  'monster:royal-boss': '/world/monsters/royal-boss.png',
};

interface AssetEntry {
  img: HTMLImageElement;
  ready: boolean;
  failed: boolean;
}

const imageCache = new Map<string, AssetEntry>();
const flashCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
let preloadStarted = false;

function canUseBrowserImages(): boolean {
  return typeof window !== 'undefined' && typeof Image !== 'undefined';
}

function loadEntry(key: string): AssetEntry | null {
  if (!canUseBrowserImages()) return null;
  let entry = imageCache.get(key);
  if (entry) return entry;
  const src = ASSET_PATHS[key];
  if (!src) return null;

  const img = new Image();
  img.decoding = 'async';
  const created: AssetEntry = { img, ready: false, failed: false };
  img.onload = () => {
    created.ready = img.naturalWidth > 0 && img.naturalHeight > 0;
  };
  img.onerror = () => {
    created.failed = true;
  };
  img.src = src;
  if (img.complete && img.naturalWidth > 0) {
    created.ready = true;
  }
  imageCache.set(key, created);
  return created;
}

export function preloadWorldAssets(): void {
  if (preloadStarted || !canUseBrowserImages()) return;
  preloadStarted = true;
  for (const key of Object.keys(ASSET_PATHS)) {
    loadEntry(key);
  }
}

function getReadyImage(key: string): HTMLImageElement | null {
  if (!canUseBrowserImages()) return null;
  if (!preloadStarted) preloadWorldAssets();
  const entry = loadEntry(key);
  if (!entry || entry.failed) return null;
  if (!entry.ready && entry.img.complete && entry.img.naturalWidth > 0) {
    entry.ready = true;
  }
  return entry.ready ? entry.img : null;
}

export function getBgImage(id: WorldBgId): HTMLImageElement | null {
  return getReadyImage('bg:' + id);
}

export function getPropImage(id: WorldPropId): HTMLImageElement | null {
  return getReadyImage('prop:' + id);
}

export function getActorImage(avatarId: string, isTeacher = false): HTMLImageElement | null {
  if (isTeacher || avatarId === 'teacher') return getReadyImage('actor:teacher');
  const normalized = /^knight-[1-6]$/.test(avatarId) ? avatarId : 'knight-1';
  return getReadyImage('actor:' + normalized);
}

export function getMonsterImage(spriteId: string): HTMLImageElement | null {
  const key = 'monster:' + spriteId;
  return ASSET_PATHS[key] ? getReadyImage(key) : getReadyImage('monster:chalk-golem');
}

/**
 * Builds & caches a warm-white silhouette canvas for 16-bit hit-flash feedback.
 */
export function getFlashSilhouette(img: HTMLImageElement): HTMLCanvasElement | null {
  if (!canUseBrowserImages() || typeof document === 'undefined') return null;
  const cached = flashCache.get(img);
  if (cached) return cached;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.drawImage !== 'function') return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#fff9df';
  ctx.fillRect(0, 0, w, h);
  flashCache.set(img, canvas);
  return canvas;
}
