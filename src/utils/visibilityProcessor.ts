import type { ImageQualityMetrics, VisibilityMode } from '../types/safety';

/**
 * Renders the live video frame onto a target processing canvas and applies
 * realistic environmental visibility degradation (Dust or Fog/Smoke) so both
 * the display and the TensorFlow.js COCO-SSD model analyse the exact degraded
 * camera image.
 */
export function renderSimulatedFrame(
  video: HTMLVideoElement,
  targetCanvas: HTMLCanvasElement,
  mode: VisibilityMode,
  visibilityLevel: number,
  timestampMs: number
): boolean {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return false;
  }

  const width = video.videoWidth;
  const height = video.videoHeight;

  if (targetCanvas.width !== width || targetCanvas.height !== height) {
    targetCanvas.width = width;
    targetCanvas.height = height;
  }

  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  // severity: 0 (100% clear) -> 1 (densest simulated dust/fog)
  const clampedVis = Math.max(15, Math.min(100, visibilityLevel));
  const severity = mode === 'normal' ? 0 : (100 - clampedVis) / 85;

  ctx.save();

  if (mode === 'normal' || severity <= 0.01) {
    ctx.filter = 'none';
    ctx.drawImage(video, 0, 0, width, height);
  } else if (mode === 'dusty') {
    const blurPx = (severity * 4.2).toFixed(2);
    const contrastPct = Math.round(100 - severity * 46);
    const sepiaPct = Math.round(severity * 58);
    const brightnessPct = Math.round(100 - severity * 14);
    ctx.filter = `blur(${blurPx}px) contrast(${contrastPct}%) sepia(${sepiaPct}%) brightness(${brightnessPct}%)`;
    ctx.drawImage(video, 0, 0, width, height);
    ctx.filter = 'none';

    // Warm suspended construction dust veil
    const dustAlpha = 0.14 + severity * 0.56;
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, `rgba(176, 134, 82, ${(dustAlpha * 0.85).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(162, 118, 68, ${dustAlpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(128, 92, 52, ${(dustAlpha * 1.1).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle drifting particulate bands (deterministic time-based, zero flicker)
    const driftX = ((timestampMs * 0.03) % width) - width * 0.25;
    const cloudGrad = ctx.createRadialGradient(
      width * 0.5 + Math.sin(timestampMs * 0.0005) * width * 0.15,
      height * 0.65,
      width * 0.05,
      width * 0.5 + driftX * 0.12,
      height * 0.6,
      width * 0.65
    );
    cloudGrad.addColorStop(0, `rgba(196, 152, 98, ${(severity * 0.34).toFixed(3)})`);
    cloudGrad.addColorStop(1, 'rgba(148, 108, 64, 0)');
    ctx.fillStyle = cloudGrad;
    ctx.fillRect(0, 0, width, height);
  } else if (mode === 'foggy') {
    const blurPx = (severity * 5.8).toFixed(2);
    const contrastPct = Math.round(100 - severity * 58);
    const saturatePct = Math.round(100 - severity * 68);
    const brightnessPct = Math.round(100 + severity * 16);
    ctx.filter = `blur(${blurPx}px) contrast(${contrastPct}%) saturate(${saturatePct}%) brightness(${brightnessPct}%)`;
    ctx.drawImage(video, 0, 0, width, height);
    ctx.filter = 'none';

    // Dense cool fog / smoke scattering veil
    const fogAlpha = 0.18 + severity * 0.64;
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, `rgba(202, 212, 222, ${(fogAlpha * 0.95).toFixed(3)})`);
    grad.addColorStop(0.6, `rgba(182, 192, 202, ${fogAlpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(155, 166, 178, ${(fogAlpha * 0.92).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Slow billowing smoke/fog bank
    const swirlX = width * (0.5 + Math.cos(timestampMs * 0.0004) * 0.18);
    const swirlY = height * (0.5 + Math.sin(timestampMs * 0.0003) * 0.12);
    const smokeGrad = ctx.createRadialGradient(
      swirlX,
      swirlY,
      width * 0.06,
      swirlX,
      swirlY,
      width * 0.58
    );
    smokeGrad.addColorStop(0, `rgba(220, 226, 232, ${(severity * 0.38).toFixed(3)})`);
    smokeGrad.addColorStop(1, 'rgba(185, 195, 205, 0)');
    ctx.fillStyle = smokeGrad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
  return true;
}

// Reusable tiny offscreen canvas for fast pixel-level image quality diagnostics
let sampleCanvas: HTMLCanvasElement | null = null;
let sampleCtx: CanvasRenderingContext2D | null = null;

/**
 * Measures real optical visibility & image quality directly from the active
 * camera frame (works both for simulated dust/fog AND physical tests like a
 * covered lens, low light, or polythene sheet over the webcam).
 */
export function analyzeImageQuality(
  sourceCanvas: HTMLCanvasElement,
  mode: VisibilityMode,
  visibilityLevel: number
): ImageQualityMetrics {
  const sampleW = 128;
  const sampleH = 72;

  if (!sampleCanvas) {
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sampleW;
    sampleCanvas.height = sampleH;
    sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  }

  if (!sampleCtx || sourceCanvas.width === 0 || sourceCanvas.height === 0) {
    return {
      brightness: 0,
      contrast: 0,
      sharpness: 0,
      overallScore: 0,
      reliability: 'poor',
      warningReason: 'No valid camera frame available.',
    };
  }

  sampleCtx.drawImage(sourceCanvas, 0, 0, sampleW, sampleH);
  const { data } = sampleCtx.getImageData(0, 0, sampleW, sampleH);
  const pixelCount = sampleW * sampleH;
  const luma = new Float32Array(pixelCount);

  let sum = 0;
  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const y = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    luma[i] = y;
    sum += y;
  }

  const meanLuma = sum / pixelCount;

  // Luminance standard deviation (contrast)
  let varianceSum = 0;
  for (let i = 0; i < pixelCount; i++) {
    const diff = luma[i] - meanLuma;
    varianceSum += diff * diff;
  }
  const stdDev = Math.sqrt(varianceSum / pixelCount);

  // Average edge gradient magnitude (sharpness / haze attenuation)
  let edgeSum = 0;
  let edgeCount = 0;
  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = y * sampleW + x;
      const gx = Math.abs(luma[idx + 1] - luma[idx - 1]);
      const gy = Math.abs(luma[idx + sampleW] - luma[idx - sampleW]);
      edgeSum += gx + gy;
      edgeCount++;
    }
  }
  const meanEdge = edgeCount > 0 ? edgeSum / edgeCount : 0;

  // Normalize metrics onto 0-100 scales tuned for typical laptop webcams
  const brightnessScore = Math.round(Math.min(100, (meanLuma / 255) * 100));
  const contrastScore = Math.round(Math.min(100, (stdDev / 62) * 100));
  const sharpnessScore = Math.round(Math.min(100, (meanEdge / 22) * 100));

  // Penalize extreme darkness or extreme whiteout
  let illuminationFactor = 1;
  if (meanLuma < 26) {
    illuminationFactor = meanLuma / 26;
  } else if (meanLuma > 235) {
    illuminationFactor = Math.max(0.15, (255 - meanLuma) / 20);
  }

  const rawOverall = (contrastScore * 0.48 + sharpnessScore * 0.52) * illuminationFactor;
  const overallScore = Math.round(Math.max(0, Math.min(100, rawOverall)));

  let reliability: 'reliable' | 'degraded' | 'poor' = 'reliable';
  let warningReason: string | null = null;

  if (meanLuma < 20) {
    reliability = 'poor';
    warningReason = 'Camera feed is too dark or lens appears obstructed.';
  } else if (meanLuma > 240 && contrastScore < 18) {
    reliability = 'poor';
    warningReason = 'Severe glare or whiteout detected — unreliable visibility.';
  } else if (overallScore < 30 || (mode !== 'normal' && visibilityLevel <= 32)) {
    reliability = 'poor';
    warningReason =
      mode !== 'normal'
        ? `Simulated ${mode === 'dusty' ? 'dust' : 'fog/smoke'} visibility is too poor for reliable AI detection.`
        : 'Severe haze, blur, or lens obstruction detected — visibility too poor for reliable detection.';
  } else if (overallScore < 52 || (mode !== 'normal' && visibilityLevel <= 60)) {
    reliability = 'degraded';
    warningReason =
      mode !== 'normal'
        ? `Reduced visibility under simulated ${mode === 'dusty' ? 'dusty' : 'foggy/smoky'} conditions — verify surroundings manually.`
        : 'Degraded image clarity detected — detection confidence may be reduced.';
  }

  return {
    brightness: brightnessScore,
    contrast: contrastScore,
    sharpness: sharpnessScore,
    overallScore,
    reliability,
    warningReason,
  };
}
