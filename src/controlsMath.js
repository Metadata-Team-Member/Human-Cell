/**
 * Pure camera-strafe, timeline-scrub, label-scale, and interact helpers.
 * No DOM and no Three.js, so node:test can cover them.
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

/** Fraction of a label's authored size. Shrinks when the camera is very close. */
export function spriteScaleFactor(distance, comfortDistance = 4.4, minFactor = 0.26) {
  if (!Number.isFinite(distance)) return minFactor;
  const dist = Math.max(0.35, distance);
  return Math.min(1, Math.max(minFactor, dist / comfortDistance));
}

/**
 * True when a world point sits in front of the camera.
 * Stops [F] offering organelles behind the view during a close follow.
 */
export function isInteractInFront(cameraPos, lookDir, point, minFacing = 0.2) {
  const dx = point[0] - cameraPos[0];
  const dy = point[1] - cameraPos[1];
  const dz = point[2] - cameraPos[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return true;
  const facing = (dx * lookDir[0] + dy * lookDir[1] + dz * lookDir[2]) / dist;
  return facing >= minFacing;
}

/** Ray and NPC search distance. Tight during follow-cam and inside the nucleus. */
export function interactSearchLimit(tight) {
  return tight ? 2.4 : 14;
}

/**
 * How far a point sits off the view axis, and a score that prefers
 * targets near screen centre over merely nearby side organelles.
 */
export function viewAlignment(cameraPos, lookDir, point) {
  const dx = point[0] - cameraPos[0];
  const dy = point[1] - cameraPos[1];
  const dz = point[2] - cameraPos[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return { dist: 0, facing: 1, lateral: 0, score: 0 };
  const facing = (dx * lookDir[0] + dy * lookDir[1] + dz * lookDir[2]) / dist;
  const along = facing * dist;
  const lateral = Math.sqrt(Math.max(0, dist * dist - along * along));
  return { dist, facing, lateral, score: lateral * 3.2 + dist * 0.08 };
}

/**
 * Choose the in-view candidate closest to the centre of the screen.
 * A centred ribosome beats a closer organelle sitting off to the side.
 */
export function pickClosestToView(cameraPos, lookDir, candidates, options = {}) {
  const minFacing = options.minFacing ?? 0.35;
  const maxDistance = options.maxDistance ?? 14;
  const maxLateral = options.maxLateral ?? 1.05;
  let best = null;
  let bestScore = Infinity;
  for (const candidate of candidates) {
    const reach = Math.min(candidate.radius ?? maxDistance, maxDistance);
    const align = viewAlignment(cameraPos, lookDir, candidate.pos);
    if (align.dist > reach) continue;
    if (align.facing < minFacing) continue;
    if (align.lateral > maxLateral) continue;
    if (align.score < bestScore) {
      bestScore = align.score;
      best = candidate.id;
    }
  }
  return best;
}

/** One hand-over-hand step. phase is 0..1. */
export function kinesinHandPose(phase) {
  const p = ((Number(phase) % 1) + 1) % 1;
  const swing = Math.sin(p * Math.PI * 2);
  return {
    progress: p,
    headLeftX: -0.04 * swing,
    headRightX: 0.04 * swing,
    neckLeft: 0.32 * swing,
    neckRight: -0.32 * swing,
    leading: swing >= 0 ? "right" : "left"
  };
}

/** Progress from the Golgi toward the plasma membrane (+ end). Cargo releases near the rim. */
export function kinesinTrackProgress(elapsed, phase = 0, speed = 0.12) {
  const progress = ((elapsed * speed + phase) % 1 + 1) % 1;
  return { progress, released: progress >= 0.88 };
}

/**
 * IgG patrol / neutralisation.
 * Blocks receptor attachment only while the virus is still outside (stage 0).
 */
export function iggDefenceState({ deployed = false, distance = Infinity, attackStage = null } = {}) {
  if (!deployed) return { mode: "off", blocked: false, label: "✚ IgG: Off" };
  const outside = attackStage === null || attackStage === 0;
  if (!outside) return { mode: "too-late", blocked: false, label: "✚ IgG cannot reach an internal virus" };
  const close = Number.isFinite(distance) && distance <= 0.55;
  if (close) {
    return { mode: "neutralised", blocked: attackStage === 0, label: "✚ IgG Neutralised — Spike Blocked" };
  }
  return { mode: "seeking", blocked: attackStage === 0, label: "✚ IgG seeking spikes" };
}

/**
 * Clean Animation Focus Mode visibility flags.
 * Automatically clears surrounding nuclear clutter, NPC callouts, [F] prompts,
 * and unrelated background labels during DNA Replication or Virus Attacks when
 * focusMode is on, and restores everything during free exploration or when toggled
 * to Surroundings.
 */
export function getFocusVisibility({ activeZone = "overview", insideNucleusUI = false, attackType = null, focusMode = true } = {}) {
  const inNucleus = activeZone === "nucleus" || Boolean(insideNucleusUI);
  const hasAttack = Boolean(attackType);
  const isAnimationActive = inNucleus || hasAttack;
  const cleanFocus = isAnimationActive && Boolean(focusMode);
  return {
    isAnimationActive,
    cleanFocus,
    showNucleusInterior: !(inNucleus && !hasAttack && cleanFocus),
    showNpcCallouts: !cleanFocus,
    showInteractPrompt: !cleanFocus,
    showBackgroundLabels: !cleanFocus
  };
}

/**
 * Ambient IgG patrol label stays hidden during an active virus attack so
 * setActionLabel is the single clean IgG Neutralised badge on screen.
 */
export function shouldShowIggPatrolLabel(attackActive) {
  return !attackActive;
}
