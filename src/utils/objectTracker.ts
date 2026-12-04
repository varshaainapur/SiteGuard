import type { DetectionCategory, RawDetection, TrackedDetection } from '../types/safety';

const VEHICLE_CLASSES = new Set([
  'car',
  'truck',
  'motorcycle',
  'bicycle',
  'bus',
  'train',
  'boat',
]);

const LABEL_MAP: Record<string, string> = {
  person: 'Human / Pedestrian',
  car: 'Car',
  truck: 'Truck',
  motorcycle: 'Motorcycle',
  bicycle: 'Bicycle',
  bus: 'Heavy Vehicle / Bus',
  'traffic light': 'Traffic Signal',
  'fire hydrant': 'Fire Hydrant',
  'stop sign': 'Stop Sign',
  bench: 'Bench / Barrier',
  chair: 'Obstacle (Chair)',
  suitcase: 'Equipment / Case',
  backpack: 'Gear / Pack',
  dog: 'Animal (Dog)',
  cat: 'Animal (Cat)',
  horse: 'Animal (Horse)',
  cow: 'Animal (Livestock)',
};

export function classifyObject(cocoClass: string): {
  category: DetectionCategory;
  displayLabel: string;
} {
  const normalized = cocoClass.toLowerCase();
  if (normalized === 'person') {
    return {
      category: 'human',
      displayLabel: LABEL_MAP.person,
    };
  }
  if (VEHICLE_CLASSES.has(normalized)) {
    return {
      category: 'vehicle',
      displayLabel: LABEL_MAP[normalized] || capitalize(normalized),
    };
  }
  return {
    category: 'obstacle',
    displayLabel: LABEL_MAP[normalized] || `Obstacle (${capitalize(normalized)})`,
  };
}

function capitalize(str: string): string {
  return str
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function computeIoU(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  const ax1 = a[0];
  const ay1 = a[1];
  const ax2 = a[0] + a[2];
  const ay2 = a[1] + a[3];

  const bx1 = b[0];
  const by1 = b[1];
  const bx2 = b[0] + b[2];
  const by2 = b[1] + b[3];

  const interX1 = Math.max(ax1, bx1);
  const interY1 = Math.max(ay1, by1);
  const interX2 = Math.min(ax2, bx2);
  const interY2 = Math.min(ay2, by2);

  const interW = Math.max(0, interX2 - interX1);
  const interH = Math.max(0, interY2 - interY1);
  const interArea = interW * interH;

  if (interArea <= 0) return 0;

  const areaA = Math.max(0, a[2]) * Math.max(0, a[3]);
  const areaB = Math.max(0, b[2]) * Math.max(0, b[3]);
  const unionArea = areaA + areaB - interArea;

  return unionArea > 0 ? interArea / unionArea : 0;
}

function centerDistanceNormalized(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  const acx = a[0] + a[2] / 2;
  const acy = a[1] + a[3] / 2;
  const bcx = b[0] + b[2] / 2;
  const bcy = b[1] + b[3] / 2;
  const diag = Math.hypot(Math.max(a[2], b[2]), Math.max(a[3], b[3])) || 1;
  return Math.hypot(acx - bcx, acy - bcy) / diag;
}

interface InternalTrack extends TrackedDetection {
  missedFrames: number;
}

/**
 * Lightweight IoU + centroid tracker that preserves object IDs across
 * consecutive webcam frames while keeping bounding boxes faithful to actual
 * model detections.
 */
export class ObjectTracker {
  private tracks: InternalTrack[] = [];
  private nextId = 1;
  private readonly maxMissedFrames = 3;

  public reset(): void {
    this.tracks = [];
    this.nextId = 1;
  }

  public update(detections: RawDetection[], now: number): TrackedDetection[] {
    const matchedTrackIds = new Set<number>();
    const nextTracks: InternalTrack[] = [];

    // Sort detections so humans and higher-confidence objects match first
    const sorted = [...detections].sort((a, b) => {
      if (a.class === 'person' && b.class !== 'person') return -1;
      if (b.class === 'person' && a.class !== 'person') return 1;
      return b.score - a.score;
    });

    for (const det of sorted) {
      const { category, displayLabel } = classifyObject(det.class);
      let bestTrack: InternalTrack | null = null;
      let bestScore = 0;

      for (const track of this.tracks) {
        if (matchedTrackIds.has(track.trackId)) continue;
        if (track.className !== det.class) continue;

        const iou = computeIoU(track.bbox, det.bbox);
        const dist = centerDistanceNormalized(track.bbox, det.bbox);

        // Accept match if IoU >= 0.22 or close centroid movement
        if (iou >= 0.22 || dist <= 0.45) {
          const matchQuality = iou + Math.max(0, 0.5 - dist);
          if (matchQuality > bestScore) {
            bestScore = matchQuality;
            bestTrack = track;
          }
        }
      }

      if (bestTrack) {
        matchedTrackIds.add(bestTrack.trackId);
        // Subtle exponential smoothing to reduce single-frame jitter while staying accurate
        const alpha = 0.72;
        const smoothedBox: [number, number, number, number] = [
          bestTrack.bbox[0] * (1 - alpha) + det.bbox[0] * alpha,
          bestTrack.bbox[1] * (1 - alpha) + det.bbox[1] * alpha,
          bestTrack.bbox[2] * (1 - alpha) + det.bbox[2] * alpha,
          bestTrack.bbox[3] * (1 - alpha) + det.bbox[3] * alpha,
        ];

        nextTracks.push({
          ...bestTrack,
          score: det.score,
          bbox: smoothedBox,
          framesVisible: bestTrack.framesVisible + 1,
          lastSeenAt: now,
          missedFrames: 0,
        });
      } else {
        nextTracks.push({
          trackId: this.nextId++,
          className: det.class,
          displayLabel,
          category,
          score: det.score,
          bbox: [...det.bbox],
          framesVisible: 1,
          lastSeenAt: now,
          missedFrames: 0,
        });
      }
    }

    // Keep briefly occluded tracks in internal memory for ID continuity,
    // but only return currently detected tracks for rendering so boxes never hallucinate.
    const carriedTracks: InternalTrack[] = [];
    for (const track of this.tracks) {
      if (!matchedTrackIds.has(track.trackId) && track.missedFrames < this.maxMissedFrames) {
        carriedTracks.push({
          ...track,
          missedFrames: track.missedFrames + 1,
        });
      }
    }

    this.tracks = [...nextTracks, ...carriedTracks];

    // Return active detections with humans prioritized first
    return nextTracks
      .map(({ missedFrames: _m, ...publicTrack }) => publicTrack)
      .sort((a, b) => {
        if (a.category === 'human' && b.category !== 'human') return -1;
        if (b.category === 'human' && a.category !== 'human') return 1;
        return b.score - a.score;
      });
  }
}
