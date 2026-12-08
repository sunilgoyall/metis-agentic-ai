/**
 * Client-side Canvas & MediaRecorder rendering engine for Metis:
 * 1. applyAiImageEditRecipe: composites real source image + AI color-grade + AI transparent SVG overlay -> PNG.
 * 2. renderVideoBlueprintToWebm: renders AI-directed multi-scene storyboard + Ken Burns + atmospheric particles -> playable WebM video.
 * 3. extractKeyframesFromVideoFile: extracts real keyframes from an uploaded/active video for AI Edit & Extend modes.
 */

export interface PixelRestorationOps {
  glareReduction?: number; // 0..100
  reflectionSuppression?: number; // 0..100
  clarity?: number; // 0..100
  sharpen?: number; // 0..100
  denoise?: number; // 0..100
  shadowRecovery?: number; // 0..100
  highlightRecovery?: number; // 0..100
}

export interface AiImageEditRecipe {
  filter: {
    brightness: number;
    contrast: number;
    saturate: number;
    sepia: number;
    grayscale: number;
    hueRotate: number;
    vignette: number;
    tintColor: string;
    tintOpacity: number;
  };
  pixelOps?: PixelRestorationOps;
  overlaySvgBase64?: string;
}

export interface ProEditorAdjustments {
  exposure: number; // -100..100
  contrast: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  temperature: number; // -100..100
  tint: number; // -100..100
  vibrance: number; // -100..100
  saturation: number; // -100..100
  clarity: number; // 0..100
  sharpen: number; // 0..100
  denoise: number; // 0..100
  glareRemove: number; // 0..100
  reflectionRemove: number; // 0..100
  vignette: number; // 0..100
  grain: number; // 0..100
  fade: number; // 0..100
  rotate: number; // -180..180
  flipH: boolean;
  flipV: boolean;
  preset: string;
}

export interface NormalizedCropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface RgbHistogram {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
}

export interface VideoBlueprintScene {
  durationSec: number;
  caption: string;
  imageDataUrl: string;
  particleEffect: "none" | "mist" | "embers" | "rain" | "snow" | "bokeh" | "stars";
  lightingTint: string;
  zoomStart: number;
  zoomEnd: number;
  panXStart: number;
  panXEnd: number;
  panYStart: number;
  panYEnd: number;
}

export interface VideoBlueprint {
  title: string;
  aspectRatio: "16:9" | "9:16";
  resolution: string;
  totalDurationSec: number;
  colorGrade: string;
  scenes: VideoBlueprintScene[];
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to decode image frame."));
    img.src = src;
  });
}

const loadImage = loadImageElement;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
}

export function applyPixelBufferDSP(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  params: {
    exposure?: number;
    contrast?: number;
    highlights?: number;
    shadows?: number;
    temperature?: number;
    tint?: number;
    vibrance?: number;
    saturation?: number;
    glareRemove?: number;
    reflectionRemove?: number;
    clarity?: number;
    sharpen?: number;
    denoise?: number;
    fade?: number;
    grain?: number;
  }
): void {
  const needsPerPixel =
    (params.exposure ?? 0) !== 0 ||
    (params.contrast ?? 0) !== 0 ||
    (params.highlights ?? 0) !== 0 ||
    (params.shadows ?? 0) !== 0 ||
    (params.temperature ?? 0) !== 0 ||
    (params.tint ?? 0) !== 0 ||
    (params.vibrance ?? 0) !== 0 ||
    (params.saturation ?? 0) !== 0 ||
    (params.glareRemove ?? 0) > 0 ||
    (params.reflectionRemove ?? 0) > 0 ||
    (params.fade ?? 0) > 0 ||
    (params.grain ?? 0) > 0;

  const needsSpatial =
    (params.sharpen ?? 0) > 0 ||
    (params.clarity ?? 0) > 0 ||
    (params.denoise ?? 0) > 0;

  if (!needsPerPixel && !needsSpatial) return;

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // 1. Optional edge-preserving denoise (fast 3x3 weighted bilateral approximation)
  const denoiseAmt = clamp((params.denoise ?? 0) / 100, 0, 1);
  if (denoiseAmt > 0.02) {
    const src = new Uint8ClampedArray(data);
    const sigmaRange = 28 + denoiseAmt * 42;
    const invTwoSigmaSq = 1 / (2 * sigmaRange * sigmaRange);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const idx = (y * w + x) * 4;
        const cr = src[idx];
        const cg = src[idx + 1];
        const cb = src[idx + 2];
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let wSum = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nIdx = ((y + dy) * w + (x + dx)) * 4;
            const nr = src[nIdx];
            const ng = src[nIdx + 1];
            const nb = src[nIdx + 2];
            const diff =
              (nr - cr) * (nr - cr) +
              (ng - cg) * (ng - cg) +
              (nb - cb) * (nb - cb);
            const weight = Math.exp(-diff * invTwoSigmaSq);
            sr += nr * weight;
            sg += ng * weight;
            sb += nb * weight;
            wSum += weight;
          }
        }
        const blend = denoiseAmt * 0.85;
        data[idx] = clamp(cr * (1 - blend) + (sr / wSum) * blend, 0, 255);
        data[idx + 1] = clamp(cg * (1 - blend) + (sg / wSum) * blend, 0, 255);
        data[idx + 2] = clamp(cb * (1 - blend) + (sb / wSum) * blend, 0, 255);
      }
    }
  }

  // 2. Per-pixel tonal, glare suppression, reflection dehaze, color & grain
  if (needsPerPixel) {
    const expMul = Math.pow(2, (params.exposure ?? 0) / 65);
    const contrastFactor = 1 + (params.contrast ?? 0) / 100;
    const highAmt = (params.highlights ?? 0) / 100;
    const shadAmt = (params.shadows ?? 0) / 100;
    const tempShift = (params.temperature ?? 0) * 0.55;
    const tintShift = (params.tint ?? 0) * 0.42;
    const satMul = 1 + (params.saturation ?? 0) / 100;
    const vibAmt = (params.vibrance ?? 0) / 100;
    const glareAmt = clamp((params.glareRemove ?? 0) / 100, 0, 1);
    const reflAmt = clamp((params.reflectionRemove ?? 0) / 100, 0, 1);
    const fadeAmt = clamp((params.fade ?? 0) / 100, 0, 1);
    const grainAmt = clamp((params.grain ?? 0) / 100, 0, 1);

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // Exposure
      if (expMul !== 1) {
        r *= expMul;
        g *= expMul;
        b *= expMul;
      }

      // White balance temperature & tint
      if (tempShift !== 0 || tintShift !== 0) {
        r += tempShift + tintShift * 0.35;
        g -= tintShift * 0.65;
        b -= tempShift - tintShift * 0.35;
      }

      // Luminance in [0..1]
      const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

      // Glare removal: soft shoulder compression on specular hotspots + chroma restoration
      if (glareAmt > 0.01 && luma > 0.68) {
        const excess = (luma - 0.68) / 0.32;
        const rolloff = 1 - glareAmt * 0.42 * excess * excess;
        r *= rolloff;
        g *= rolloff;
        b *= rolloff;
        // Restore local color depth under washed-out highlights
        const mid = (r + g + b) / 3;
        const chromaBoost = 1 + glareAmt * 0.38 * excess;
        r = mid + (r - mid) * chromaBoost;
        g = mid + (g - mid) * chromaBoost;
        b = mid + (b - mid) * chromaBoost;
      }

      // Reflection suppression: remove veiling white haze (dark-channel dehaze + contrast)
      if (reflAmt > 0.01) {
        const minC = Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        const chroma = maxC - minC;
        // Veiling glare/reflections have high minimum channel and low chroma
        const veilFactor = clamp(minC / 255, 0, 1) * (1 - clamp(chroma / 255, 0, 1));
        const subtract = veilFactor * reflAmt * 72;
        const gain = 1 + reflAmt * 0.24;
        r = (r - subtract) * gain;
        g = (g - subtract) * gain;
        b = (b - subtract) * gain;
      }

      // Highlights & Shadows selective tonal curve
      if (highAmt !== 0 && luma > 0.45) {
        const weight = Math.pow((luma - 0.45) / 0.55, 1.4);
        const delta = highAmt * weight * 75;
        r += delta;
        g += delta;
        b += delta;
      }
      if (shadAmt !== 0 && luma < 0.55) {
        const weight = Math.pow((0.55 - luma) / 0.55, 1.35);
        const delta = shadAmt * weight * 78;
        r += delta;
        g += delta;
        b += delta;
      }

      // Contrast around 128 midpoint
      if (contrastFactor !== 1) {
        r = (r - 128) * contrastFactor + 128;
        g = (g - 128) * contrastFactor + 128;
        b = (b - 128) * contrastFactor + 128;
      }

      // Vibrance (boosts muted tones more than already-saturated tones) + Saturation
      if (vibAmt !== 0 || satMul !== 1) {
        const avg = (r + g + b) / 3;
        const mx = Math.max(r, g, b);
        const satNow = mx > 0 ? (mx - Math.min(r, g, b)) / mx : 0;
        const effMul = satMul + vibAmt * (1 - satNow);
        r = avg + (r - avg) * effMul;
        g = avg + (g - avg) * effMul;
        b = avg + (b - avg) * effMul;
      }

      // Matte film fade (lifts black floor)
      if (fadeAmt > 0.01) {
        const floor = fadeAmt * 38;
        const scale = (255 - floor) / 255;
        r = r * scale + floor;
        g = g * scale + floor;
        b = b * scale + floor;
      }

      // Organic film grain
      if (grainAmt > 0.01) {
        const noise = (Math.random() - 0.5) * grainAmt * 44;
        r += noise;
        g += noise;
        b += noise;
      }

      data[i] = clamp(r, 0, 255);
      data[i + 1] = clamp(g, 0, 255);
      data[i + 2] = clamp(b, 0, 255);
    }
  }

  // 3. Unsharp mask for Sharpness & Micro-Contrast Clarity
  const sharpStrength =
    clamp((params.sharpen ?? 0) / 100, 0, 1) * 0.9 +
    clamp((params.clarity ?? 0) / 100, 0, 1) * 0.45;

  if (sharpStrength > 0.02) {
    const src = new Uint8ClampedArray(data);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const idx = (y * w + x) * 4;
        const top = ((y - 1) * w + x) * 4;
        const bot = ((y + 1) * w + x) * 4;
        const left = (y * w + (x - 1)) * 4;
        const right = (y * w + (x + 1)) * 4;

        for (let c = 0; c < 3; c += 1) {
          const blur =
            (src[top + c] + src[bot + c] + src[left + c] + src[right + c]) *
            0.25;
          const detail = src[idx + c] - blur;
          data[idx + c] = clamp(src[idx + c] + detail * sharpStrength, 0, 255);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

export function computeRgbHistogram(canvas: HTMLCanvasElement): RgbHistogram {
  const bins = 64;
  const r = new Array<number>(bins).fill(0);
  const g = new Array<number>(bins).fill(0);
  const b = new Array<number>(bins).fill(0);
  const luma = new Array<number>(bins).fill(0);

  const sampleCanvas = document.createElement("canvas");
  const sw = Math.min(256, canvas.width || 256);
  const sh = Math.max(1, Math.round((sw * (canvas.height || 1)) / Math.max(1, canvas.width || 1)));
  sampleCanvas.width = sw;
  sampleCanvas.height = sh;
  const sctx = sampleCanvas.getContext("2d");
  if (!sctx) return { r, g, b, luma };

  sctx.drawImage(canvas, 0, 0, sw, sh);
  const { data } = sctx.getImageData(0, 0, sw, sh);
  let maxVal = 1;
  for (let i = 0; i < data.length; i += 4) {
    const rb = Math.min(bins - 1, data[i] >> 2);
    const gb = Math.min(bins - 1, data[i + 1] >> 2);
    const bb = Math.min(bins - 1, data[i + 2] >> 2);
    const lb = Math.min(
      bins - 1,
      Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) >> 2
    );
    r[rb] += 1;
    g[gb] += 1;
    b[bb] += 1;
    luma[lb] += 1;
    if (luma[lb] > maxVal) maxVal = luma[lb];
  }
  for (let i = 0; i < bins; i += 1) {
    r[i] = Math.min(1, r[i] / maxVal);
    g[i] = Math.min(1, g[i] / maxVal);
    b[i] = Math.min(1, b[i] / maxVal);
    luma[i] = Math.min(1, luma[i] / maxVal);
  }
  return { r, g, b, luma };
}

export async function renderProEditedImage(opts: {
  sourceDataUrl: string;
  adjustments: ProEditorAdjustments;
  crop?: NormalizedCropRect | null;
  maxEdgePx?: number;
  format?: "image/png" | "image/jpeg" | "image/webp";
  quality?: number;
}): Promise<{ dataUrl: string; width: number; height: number; histogram: RgbHistogram }> {
  const img = await loadImage(opts.sourceDataUrl);
  const natW = img.naturalWidth || 1280;
  const natH = img.naturalHeight || 720;

  const crop = opts.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const sx = clamp(Math.round(crop.x * natW), 0, natW - 1);
  const sy = clamp(Math.round(crop.y * natH), 0, natH - 1);
  const sw = clamp(Math.round(crop.w * natW), 16, natW - sx);
  const sh = clamp(Math.round(crop.h * natH), 16, natH - sy);

  const adj = opts.adjustments;
  const rad = (adj.rotate * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));

  let targetW = Math.round(sw * absCos + sh * absSin);
  let targetH = Math.round(sw * absSin + sh * absCos);

  const maxEdge = opts.maxEdgePx ?? Math.max(targetW, targetH);
  const longest = Math.max(targetW, targetH);
  if (longest !== maxEdge && maxEdge > 0) {
    const scale = maxEdge / longest;
    targetW = Math.max(16, Math.round(targetW * scale));
    targetH = Math.max(16, Math.round(targetH * scale));
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const drawW = Math.round((sw / Math.max(1, sw * absCos + sh * absSin)) * targetW);
  const drawH = Math.round((sh / Math.max(1, sw * absSin + sh * absCos)) * targetH);

  ctx.save();
  ctx.translate(targetW / 2, targetH / 2);
  ctx.rotate(rad);
  ctx.scale(adj.flipH ? -1 : 1, adj.flipV ? -1 : 1);
  ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  applyPixelBufferDSP(ctx, targetW, targetH, {
    exposure: adj.exposure,
    contrast: adj.contrast,
    highlights: adj.highlights,
    shadows: adj.shadows,
    temperature: adj.temperature,
    tint: adj.tint,
    vibrance: adj.vibrance,
    saturation: adj.saturation,
    glareRemove: adj.glareRemove,
    reflectionRemove: adj.reflectionRemove,
    clarity: adj.clarity,
    sharpen: adj.sharpen,
    denoise: adj.denoise,
    fade: adj.fade,
    grain: adj.grain,
  });

  // Vignette
  const vig = clamp(adj.vignette / 100, 0, 1);
  if (vig > 0.02) {
    const grad = ctx.createRadialGradient(
      targetW / 2,
      targetH / 2,
      Math.min(targetW, targetH) * 0.25,
      targetW / 2,
      targetH / 2,
      Math.max(targetW, targetH) * 0.72
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${(vig * 0.78).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, targetW, targetH);
  }

  const histogram = computeRgbHistogram(canvas);
  const mime = opts.format || "image/png";
  const dataUrl =
    mime === "image/png"
      ? canvas.toDataURL(mime)
      : canvas.toDataURL(mime, clamp(opts.quality ?? 0.94, 0.5, 1));

  return { dataUrl, width: targetW, height: targetH, histogram };
}

export async function applyAiImageEditRecipe(
  sourceDataUrl: string,
  recipe: AiImageEditRecipe
): Promise<{ dataUrl: string; mimeType: string }> {
  const baseImg = await loadImage(sourceDataUrl);
  const w = Math.min(2048, Math.max(512, baseImg.naturalWidth || 1280));
  const h = Math.min(2048, Math.max(512, baseImg.naturalHeight || 720));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  const f = recipe.filter;
  const brightness = clamp(Number(f.brightness) || 100, 50, 165);
  const contrast = clamp(Number(f.contrast) || 100, 55, 175);
  const saturate = clamp(Number(f.saturate) || 100, 0, 200);
  const sepia = clamp(Number(f.sepia) || 0, 0, 100);
  const grayscale = clamp(Number(f.grayscale) || 0, 0, 100);
  const hueRotate = clamp(Number(f.hueRotate) || 0, -180, 180);

  ctx.save();
  ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) sepia(${sepia}%) grayscale(${grayscale}%) hue-rotate(${hueRotate}deg)`;
  ctx.drawImage(baseImg, 0, 0, w, h);
  ctx.restore();

  // Apply AI-directed pixel restoration DSP if provided
  if (recipe.pixelOps) {
    applyPixelBufferDSP(ctx, w, h, {
      glareRemove: clamp(Number(recipe.pixelOps.glareReduction) || 0, 0, 100),
      reflectionRemove: clamp(
        Number(recipe.pixelOps.reflectionSuppression) || 0,
        0,
        100
      ),
      clarity: clamp(Number(recipe.pixelOps.clarity) || 0, 0, 100),
      sharpen: clamp(Number(recipe.pixelOps.sharpen) || 0, 0, 100),
      denoise: clamp(Number(recipe.pixelOps.denoise) || 0, 0, 100),
      shadows: clamp(Number(recipe.pixelOps.shadowRecovery) || 0, 0, 100),
      highlights: -clamp(Number(recipe.pixelOps.highlightRecovery) || 0, 0, 100),
    });
  }

  // Subtle AI lighting tint
  const tintOpacity = clamp(Number(f.tintOpacity) || 0, 0, 0.45);
  if (tintOpacity > 0.01 && f.tintColor) {
    ctx.save();
    ctx.globalAlpha = tintOpacity;
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = f.tintColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // AI-generated transparent SVG atmospheric/artistic overlay
  if (recipe.overlaySvgBase64) {
    try {
      const overlayImg = await loadImage(
        `data:image/svg+xml;base64,${recipe.overlaySvgBase64}`
      );
      ctx.save();
      ctx.drawImage(overlayImg, 0, 0, w, h);
      ctx.restore();
    } catch {
      // Ignore malformed SVG overlay while preserving color grade
    }
  }

  // Optional radial vignette
  const vignette = clamp(Number(f.vignette) || 0, 0, 0.85);
  if (vignette > 0.02) {
    const grad = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.28,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.72
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${vignette.toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  return {
    dataUrl: canvas.toDataURL("image/png"),
    mimeType: "image/png",
  };
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

function createParticles(count: number, w: number, h: number): Particle[] {
  const list: Particle[] = [];
  for (let i = 0; i < count; i += 1) {
    list.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      size: 1.5 + Math.random() * 4,
      alpha: 0.25 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  effect: VideoBlueprintScene["particleEffect"],
  tint: string,
  w: number,
  h: number,
  tSec: number
) {
  if (effect === "none") return;
  ctx.save();

  for (const p of particles) {
    if (effect === "embers") {
      p.y -= (0.8 + p.size * 0.28);
      p.x += Math.sin(tSec * 2 + p.phase) * 0.7;
      if (p.y < -10) {
        p.y = h + 10;
        p.x = Math.random() * w;
      }
      ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(tSec * 5 + p.phase));
      ctx.fillStyle = tint || "#F59E0B";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else if (effect === "rain") {
      p.y += 14 + p.size * 2;
      p.x -= 2.2;
      if (p.y > h + 20) {
        p.y = -20;
        p.x = Math.random() * (w + 120);
      }
      ctx.globalAlpha = p.alpha * 0.48;
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 4, p.y + 18);
      ctx.stroke();
    } else if (effect === "snow") {
      p.y += 1.2 + p.size * 0.35;
      p.x += Math.sin(tSec * 1.4 + p.phase) * 0.9;
      if (p.y > h + 10) {
        p.y = -10;
        p.x = Math.random() * w;
      }
      ctx.globalAlpha = p.alpha * 0.75;
      ctx.fillStyle = "#F8FAFC";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (effect === "mist") {
      p.x += 0.45 + p.size * 0.1;
      if (p.x > w + 160) p.x = -160;
      const rad = p.size * 38;
      const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, rad);
      grad.addColorStop(0, "rgba(255,255,255,0.08)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    } else if (effect === "stars") {
      const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(tSec * 2.2 + p.phase));
      ctx.globalAlpha = p.alpha * twinkle;
      ctx.fillStyle = "#FFFBEB";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // bokeh
      p.x += Math.cos(tSec * 0.4 + p.phase) * 0.35;
      p.y += Math.sin(tSec * 0.35 + p.phase) * 0.25;
      const rad = p.size * 7;
      ctx.globalAlpha = p.alpha * 0.18;
      ctx.fillStyle = tint || "#E5A93B";
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawCoverTransform(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  zoom: number,
  panX: number,
  panY: number,
  alpha: number,
  colorGrade: string
) {
  const imgRatio = (img.naturalWidth || w) / Math.max(1, img.naturalHeight || h);
  const canvasRatio = w / h;
  let baseW = w;
  let baseH = h;
  if (imgRatio > canvasRatio) {
    baseH = h;
    baseW = h * imgRatio;
  } else {
    baseW = w;
    baseH = w / imgRatio;
  }

  const drawW = baseW * zoom;
  const drawH = baseH * zoom;
  const dx = (w - drawW) / 2 + panX * w;
  const dy = (h - drawH) / 2 + panY * h;

  ctx.save();
  ctx.globalAlpha = alpha;
  if (colorGrade) {
    ctx.filter = colorGrade;
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function pickSupportedVideoMime(): string {
  if (typeof MediaRecorder === "undefined") return "video/webm";
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/webm";
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to encode video buffer."));
    reader.readAsDataURL(blob);
  });
}

export async function renderVideoBlueprintToWebm(
  blueprint: VideoBlueprint,
  onProgress?: (percent: number, sceneIndex: number, totalScenes: number) => void
): Promise<{ dataUrl: string; mimeType: string }> {
  const isVertical = blueprint.aspectRatio === "9:16";
  const isSmall = blueprint.resolution === "360p";
  const w = isVertical ? (isSmall ? 360 : 540) : isSmall ? 640 : 960;
  const h = isVertical ? (isSmall ? 640 : 960) : isSmall ? 360 : 540;

  const decodedImages = await Promise.all(
    blueprint.scenes.map((sc) => loadImage(sc.imageDataUrl))
  );

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas rendering context unavailable.");

  if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
    throw new Error("This browser does not support video encoding.");
  }

  const mimeType = pickSupportedVideoMime();
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_200_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const sceneTimings: Array<{ start: number; end: number; dur: number }> = [];
  let cursor = 0;
  for (const sc of blueprint.scenes) {
    const dur = Math.max(1.4, sc.durationSec || 2.5);
    sceneTimings.push({ start: cursor, end: cursor + dur, dur });
    cursor += dur;
  }
  const totalSec = Math.max(2.5, cursor);
  const particles = createParticles(48, w, h);

  const recordedBlob = await new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error("Video encoder error."));
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType.split(";")[0] || "video/webm" }));
    };

    recorder.start(250);
    const startPerf = performance.now();

    const renderFrame = (now: number) => {
      const elapsedSec = (now - startPerf) / 1000;
      const clampedT = Math.min(elapsedSec, totalSec);

      let activeIdx = sceneTimings.length - 1;
      for (let i = 0; i < sceneTimings.length; i += 1) {
        if (clampedT < sceneTimings[i].end) {
          activeIdx = i;
          break;
        }
      }

      const timing = sceneTimings[activeIdx];
      const sc = blueprint.scenes[activeIdx];
      const progressInScene = clamp(
        (clampedT - timing.start) / Math.max(0.01, timing.dur),
        0,
        1
      );
      const eased = easeInOutSine(progressInScene);

      const zoom = sc.zoomStart + (sc.zoomEnd - sc.zoomStart) * eased;
      const panX = sc.panXStart + (sc.panXEnd - sc.panXStart) * eased;
      const panY = sc.panYStart + (sc.panYEnd - sc.panYStart) * eased;

      ctx.fillStyle = "#080A0D";
      ctx.fillRect(0, 0, w, h);

      // Smooth crossfade from previous scene during first 0.55s
      const fadeDur = 0.55;
      const timeIntoScene = clampedT - timing.start;
      if (activeIdx > 0 && timeIntoScene < fadeDur) {
        const prevSc = blueprint.scenes[activeIdx - 1];
        drawCoverTransform(
          ctx,
          decodedImages[activeIdx - 1],
          w,
          h,
          prevSc.zoomEnd,
          prevSc.panXEnd,
          prevSc.panYEnd,
          1,
          blueprint.colorGrade
        );
        drawCoverTransform(
          ctx,
          decodedImages[activeIdx],
          w,
          h,
          zoom,
          panX,
          panY,
          clamp(timeIntoScene / fadeDur, 0, 1),
          blueprint.colorGrade
        );
      } else {
        drawCoverTransform(
          ctx,
          decodedImages[activeIdx],
          w,
          h,
          zoom,
          panX,
          panY,
          1,
          blueprint.colorGrade
        );
      }

      // Subtle atmospheric lighting glow
      if (sc.lightingTint) {
        ctx.save();
        ctx.globalAlpha = 0.1;
        ctx.globalCompositeOperation = "screen";
        const glow = ctx.createRadialGradient(
          w * 0.5,
          h * 0.35,
          w * 0.05,
          w * 0.5,
          h * 0.5,
          w * 0.75
        );
        glow.addColorStop(0, sc.lightingTint);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Animated atmospheric particles
      drawParticles(
        ctx,
        particles,
        sc.particleEffect,
        sc.lightingTint,
        w,
        h,
        clampedT
      );

      // Subtle cinema vignette
      const vig = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.35,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.75
      );
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(0,0,0,0.42)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // Subtle cinematic caption bar
      if (sc.caption) {
        const capAlpha =
          progressInScene < 0.15
            ? progressInScene / 0.15
            : progressInScene > 0.85
              ? (1 - progressInScene) / 0.15
              : 1;
        ctx.save();
        ctx.globalAlpha = clamp(capAlpha, 0, 1) * 0.86;
        ctx.font = `500 ${Math.max(14, Math.round(h * 0.028))}px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.shadowColor = "rgba(0,0,0,0.85)";
        ctx.shadowBlur = 10;
        ctx.fillStyle = "#F8FAFC";
        ctx.fillText(sc.caption, w / 2, h - Math.round(h * 0.065), w * 0.84);
        ctx.restore();
      }

      onProgress?.(
        Math.min(99, Math.round((clampedT / totalSec) * 100)),
        activeIdx + 1,
        blueprint.scenes.length
      );

      if (elapsedSec < totalSec) {
        requestAnimationFrame(renderFrame);
      } else {
        onProgress?.(100, blueprint.scenes.length, blueprint.scenes.length);
        recorder.stop();
      }
    };

    requestAnimationFrame(renderFrame);
  });

  const dataUrl = await blobToDataUrl(recordedBlob);
  return {
    dataUrl,
    mimeType: recordedBlob.type || "video/webm",
  };
}

export async function extractKeyframesFromVideoSource(
  srcUrl: string,
  frameCount = 3
): Promise<File[]> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.src = srcUrl;

    const cleanup = () => {
      video.src = "";
    };

    video.onerror = () => {
      cleanup();
      resolve([]);
    };

    video.onloadedmetadata = async () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2;
      const w = Math.min(960, video.videoWidth || 640);
      const h = Math.min(960, video.videoHeight || 360);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        cleanup();
        resolve([]);
        return;
      }

      const files: File[] = [];
      for (let i = 0; i < frameCount; i += 1) {
        const targetTime =
          frameCount === 1
            ? Math.min(duration * 0.5, Math.max(0, duration - 0.1))
            : (duration * i) / Math.max(1, frameCount - 1);

        await new Promise<void>((seekDone) => {
          const onSeeked = () => {
            video.removeEventListener("seeked", onSeeked);
            seekDone();
          };
          video.addEventListener("seeked", onSeeked);
          video.currentTime = Math.min(Math.max(0, targetTime), Math.max(0, duration - 0.05));
          setTimeout(seekDone, 900);
        });

        ctx.drawImage(video, 0, 0, w, h);
        const blob = await new Promise<Blob | null>((r) =>
          canvas.toBlob(r, "image/jpeg", 0.88)
        );
        if (blob) {
          files.push(new File([blob], `keyframe-${i + 1}.jpg`, { type: "image/jpeg" }));
        }
      }
      cleanup();
      resolve(files);
    };
  });
}
