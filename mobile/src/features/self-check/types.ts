export type Side = 'left' | 'right';

export type FindingKind =
  | 'lump'
  | 'pain'
  | 'tenderness'
  | 'skin'
  | 'nipple'
  | 'swelling'
  | 'underarm';

export type Change = 'new' | 'same' | 'smaller' | 'larger' | 'unsure';

export type TriageLevel = 'routine' | 'discuss' | 'soon' | 'urgent';

export type Distance = 'near' | 'mid' | 'far';

export type Size = 'pea' | 'grape' | 'walnut' | 'larger' | 'unsure';

export interface Finding {
  kind: FindingKind;
  value: string;
  side: Side | null;
  clock: number | null;
  distance: Distance | null;
  size: Size | null;
  change: Change | null;
  evaluated: boolean | null;
  notes: string;
}

export interface SelfCheckSession {
  id: string;
  startedAt: string;
  completedAt: string;
  cameraUsed: boolean;
  stepsCompleted: string[];
  corrections: number;
  findings: Finding[];
  /** Abnormal findings from the previous check, used to catch a change the user called "same". */
  baseline?: Finding[];
  triage: TriageLevel;
  /** Period end used to time the next reminder, when one was known. */
  periodEnd?: string | null;
  notes: string;
}

export interface SelfCheckSettings {
  enabled: boolean;
  hour: number;
  anchor: 'cycle' | 'fixed';
  /** Day of the month used when no cycle is available. 1–28. */
  day: number;
  camera: boolean;
  onboarded: boolean;
}

export interface CameraCoachStatus {
  present: boolean;
  palm: boolean;
  fist: boolean;
  spread: boolean;
  still: boolean;
  zone: string | null;
  fps: number;
  message: string;
}

export type CoachMessage = { type: 'ready' } | { type: 'status'; status: CameraCoachStatus } | { type: 'error'; message: string };