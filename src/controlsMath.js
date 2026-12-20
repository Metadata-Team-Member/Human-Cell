/**
 * Pure camera-strafe and timeline-scrub helpers.
 * No DOM and no Three.js, so node:test can cover the NaN guard.
 */

export const MAX_PITCH_RAD = (85 * Math.PI) / 180;

export function clampPitch(pitchRadians) {
  if (!Number.isFinite(pitchRadians)) return 0;
  return Math.max(-MAX_PITCH_RAD, Math.min(MAX_PITCH_RAD, pitchRadians));
}

function hypot3(x, y, z) {
  return Math.hypot(x, y, z);
}

/**
 * Camera right = normalize(forward × up).
 * When forward is nearly collinear with world up, fall back to a horizontal
 * right vector so strafing can never write NaN into the camera.
 */
export function safeHorizontalRight(forward, up = [0, 1, 0], epsilon = 1e-3) {
  const fx = Number(forward[0]) || 0;
  const fy = Number(forward[1]) || 0;
  const fz = Number(forward[2]) || 0;
  const ux = Number(up[0]) || 0;
  const uy = Number(up[1]) || 0;
  const uz = Number(up[2]) || 0;

  let rx = fy * uz - fz * uy;
  let ry = fz * ux - fx * uz;
  let rz = fx * uy - fy * ux;

  const flen = hypot3(fx, fy, fz);
  const alignment = flen > 1e-8 ? Math.abs(fx * ux + fy * uy + fz * uz) / flen : 1;
  let len = hypot3(rx, ry, rz);
  if (alignment > 0.98 || len < epsilon) {
    const hlen = Math.hypot(fx, fz);
    if (hlen > 1e-4) {
      // forward × +Y for a flattened forward is (-fz, 0, fx)
      rx = -fz;
      ry = 0;
      rz = fx;
    } else {
      rx = 1;
      ry = 0;
      rz = 0;
    }
    len = hypot3(rx, ry, rz);
  }
  if (!(len > 1e-8)) return [1, 0, 0];
  return [rx / len, ry / len, rz / len];
}

/** Scrubber flag so playback cannot overwrite the range while it is being dragged. */
export function createScrubState() {
  return {
    isScrubbing: false,
    onPointerDown() {
      this.isScrubbing = true;
    },
    onInput() {
      this.isScrubbing = true;
    },
    onPointerUp() {
      this.isScrubbing = false;
    },
    onChange() {
      this.isScrubbing = false;
    },
    shouldWriteSlider() {
      return !this.isScrubbing;
    }
  };
}
