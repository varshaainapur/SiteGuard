import type { TrackedDetection, VisibilityMode } from '../types/safety';

/**
 * Draws crisp industrial safety bounding boxes, corner reticles, class labels,
 * tracking IDs, and confidence percentages directly on the camera display canvas.
 * Humans receive high-contrast critical red framing; vehicles and obstacles
 * receive amber/orange safety framing.
 */
export function drawDetectionsOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  detections: TrackedDetection[],
  visibilityMode: VisibilityMode,
  visibilityLevel: number
): void {
  // Subtle forward safety-zone guide rails at bottom of viewport (purely spatial reference)
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.24)';
  ctx.lineWidth = Math.max(1.5, width / 640);
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(width * 0.14, height);
  ctx.lineTo(width * 0.34, height * 0.62);
  ctx.lineTo(width * 0.66, height * 0.62);
  ctx.lineTo(width * 0.86, height);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const scale = Math.max(0.85, Math.min(1.4, width / 960));
  const fontSize = Math.round(13 * scale);
  const paddingX = Math.round(8 * scale);
  const paddingY = Math.round(4 * scale);

  // Draw obstacles first, then humans on top so humans are never occluded
  const ordered = [...detections].sort((a, b) => {
    if (a.category === 'human' && b.category !== 'human') return 1;
    if (b.category === 'human' && a.category !== 'human') return -1;
    return 0;
  });

  for (const det of ordered) {
    const [rawX, rawY, rawW, rawH] = det.bbox;
    const x = Math.max(2, Math.min(width - 4, rawX));
    const y = Math.max(2, Math.min(height - 4, rawY));
    const w = Math.max(10, Math.min(width - x - 2, rawW));
    const h = Math.max(10, Math.min(height - y - 2, rawH));

    const isHuman = det.category === 'human';
    const isVehicle = det.category === 'vehicle';

    const strokeColor = isHuman ? '#EF4444' : isVehicle ? '#F59E0B' : '#FB923C';
    const fillTint = isHuman
      ? 'rgba(239, 68, 68, 0.14)'
      : isVehicle
        ? 'rgba(245, 158, 11, 0.10)'
        : 'rgba(251, 146, 60, 0.10)';
    const labelBg = isHuman ? '#DC2626' : '#D97706';
    const labelText = isHuman ? '#FFFFFF' : '#0D0F12';

    ctx.save();

    // Subtle interior tint
    ctx.fillStyle = fillTint;
    ctx.fillRect(x, y, w, h);

    // Main hairline bounding box
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = isHuman ? Math.max(2.5, 2.5 * scale) : Math.max(2, 2 * scale);
    ctx.strokeRect(x, y, w, h);

    // High-visibility industrial corner brackets
    const cornerLen = Math.min(20 * scale, w * 0.28, h * 0.28);
    ctx.lineWidth = isHuman ? Math.max(4, 3.8 * scale) : Math.max(3, 3 * scale);
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x, y + cornerLen);
    ctx.lineTo(x, y);
    ctx.lineTo(x + cornerLen, y);
    // Top-right
    ctx.moveTo(x + w - cornerLen, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + cornerLen);
    // Bottom-right
    ctx.moveTo(x + w, y + h - cornerLen);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - cornerLen, y + h);
    // Bottom-left
    ctx.moveTo(x + cornerLen, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + h - cornerLen);
    ctx.stroke();

    // Label tag above (or inside top if near top edge)
    const confidencePct = Math.round(det.score * 100);
    const prefix = isHuman ? 'HUMAN' : det.displayLabel.toUpperCase();
    const text = `${prefix} #${det.trackId}  ${confidencePct}%`;

    ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
    const metrics = ctx.measureText(text);
    const boxW = Math.ceil(metrics.width) + paddingX * 2;
    const boxH = fontSize + paddingY * 2 + 2;

    const labelX = Math.max(2, Math.min(width - boxW - 2, x));
    const labelY = y - boxH - 4 >= 2 ? y - boxH - 4 : y + 4;

    ctx.fillStyle = labelBg;
    ctx.fillRect(labelX, labelY, boxW, boxH);

    ctx.fillStyle = labelText;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, labelX + paddingX, labelY + boxH / 2 + 0.5);

    ctx.restore();
  }

  // Subtle on-canvas environmental simulation watermark tag ONLY when simulation is active
  if (visibilityMode !== 'normal') {
    ctx.save();
    const simText =
      visibilityMode === 'dusty'
        ? `SIMULATED DUST · VISIBILITY ${visibilityLevel}%`
        : `SIMULATED FOG / SMOKE · VISIBILITY ${visibilityLevel}%`;
    ctx.font = `600 ${Math.round(12 * scale)}px "JetBrains Mono", monospace`;
    const textW = ctx.measureText(simText).width;
    const pad = 10;
    const bx = 14;
    const by = 14;
    const bh = 26;
    ctx.fillStyle = 'rgba(13, 15, 18, 0.82)';
    ctx.fillRect(bx, by, textW + pad * 2, bh);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, textW + pad * 2, bh);
    ctx.fillStyle = '#FBBF24';
    ctx.textBaseline = 'middle';
    ctx.fillText(simText, bx + pad, by + bh / 2);
    ctx.restore();
  }
}
