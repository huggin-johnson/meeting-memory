/**
 * Global Constants for Meeting Memory
 */

export const HUD_DIMENSIONS = {
  DEFAULT_WIDTH: 380,
  DEFAULT_HEIGHT: 520,
  MIN_WIDTH: 320,
  MIN_HEIGHT: 200,
  MAX_WIDTH: 600,
  MAX_HEIGHT: 850,
  COLLAPSED_WIDTH: 260,
  COLLAPSED_HEIGHT: 64,
} as const;

export const FUMBLE_THRESHOLDS = {
  NORMAL_MAX: 40,
  POTENTIAL_FUMBLE: 40,
  LIKELY_FUMBLE: 70,
  STRONG_FUMBLE: 85,
} as const;

export const INTERVENTION_COOLDOWN_MS = 6000; // 6 seconds cooldown between interventions
export const RECOVERY_CUE_AUTO_DISMISS_MS = 12000; // 12 seconds auto dismiss if no speech detected

export const COMMON_FILLERS_ENGLISH = [
  'uh',
  'um',
  'basically',
  'like',
  'you know',
  'so',
  'actually',
  'i mean',
  'sort of',
  'kind of',
  'literally',
  'right',
];

export const COMMON_FILLERS_HINGLISH = [
  'matlab',
  'yaani',
  'dekho',
  'toh',
  'aur kya',
  'woh',
  'aisa hai ki',
  'basically humne',
];

export const APP_NAME = 'Meeting Memory';
export const APP_ID = 'com.meetingmemory.desktop';
