// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Theme / Color Tokens
// ═══════════════════════════════════════════════════════════════

export const COLORS = {
  sat: {
    online:   '#22c55e',
    relay:    '#3b82f6',
    degraded: '#eab308',
    offline:  '#ef4444',
    far:      '#6b7280',
  },
  xfer: {
    direct: '#00f0ff',
    relay:  '#8b5cf6',
    mule:   '#fbbf24',
  },
  log: {
    CHUNK:  '#22c55e',
    ENCODE: '#eab308',
    HASH:   '#9ca3af',
    PLACE:  '#06b6d4',
    ROUTE:  '#00f0ff',
    XFER:   '#8b5cf6',
    VERIFY: '#22c55e',
    IMPACT: '#ef4444',
    DAMAGE: '#fbbf24',
    DTN:      '#fbbf24',
    RECOVERY: '#22d3ee',
    DONE:     '#22c55e',
  },
  scene: {
    globeWire:    '#1a1a2e',
    orbitalPath:  'rgba(255, 255, 255, 0.08)',
    islIdle:      '#00f0ff',
    islActive:    '#00f0ff',
    groundVis:    '#22c55e',
  },
} as const;

export const EARTH_RADIUS = 1; // normalized scene units
export const ORBITAL_RADIUS = 1.087; // 6921/6371 ≈ 1.087 in normalized units
export const SAT_VISUAL_RADIUS = 1.3; // exaggerated orbital radius for visual clarity
export const SCENE_SCALE = 1 / 6371; // km to scene units
