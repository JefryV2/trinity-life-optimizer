import type { Side } from './types';

export interface SelfCheckStep {
  id: string;
  title: string;
  subtitle: string;
  instruction: string;
  seconds: number;
  camera: boolean;
  side: Side | null;
  zones: string[];
  zoneSeconds: number;
}

const ZONES = ['Upper outer', 'Lower outer', 'Upper inner', 'Lower inner', 'Tail'];

export const SELF_CHECK_STEPS: SelfCheckStep[] = [
  {
    id: 'look',
    title: 'Look',
    subtitle: 'In front of a mirror',
    instruction:
      'Arms down, then raise them overhead, then hands on hips. Look for dimpling, redness, or a nipple that has changed.',
    seconds: 45,
    camera: false,
    side: null,
    zones: [],
    zoneSeconds: 0,
  },
  {
    id: 'stand-left',
    title: 'Feel — left breast',
    subtitle: 'Standing, left arm overhead',
    instruction:
      'Use the pads of your three middle fingers. Small circles, then up and down. Light, medium, then deep pressure.',
    seconds: 75,
    camera: true,
    side: 'left',
    zones: ZONES,
    zoneSeconds: 15,
  },
  {
    id: 'stand-right',
    title: 'Feel — right breast',
    subtitle: 'Standing, right arm overhead',
    instruction:
      'Same technique on the right. Cover the whole breast, including the area toward the armpit.',
    seconds: 75,
    camera: true,
    side: 'right',
    zones: ZONES,
    zoneSeconds: 15,
  },
  {
    id: 'lie-left',
    title: 'Feel — left breast',
    subtitle: 'Lying down, pillow under the left shoulder',
    instruction:
      'Lie flat with a pillow under the left shoulder and left arm behind your head. Feel the same five areas with flat fingertips.',
    seconds: 75,
    camera: false,
    side: 'left',
    zones: ZONES,
    zoneSeconds: 15,
  },
  {
    id: 'lie-right',
    title: 'Feel — right breast',
    subtitle: 'Lying down, pillow under the right shoulder',
    instruction:
      'Switch sides. Keep the pressure light enough that you are feeling tissue, not pressing into the chest wall.',
    seconds: 75,
    camera: false,
    side: 'right',
    zones: ZONES,
    zoneSeconds: 15,
  },
  {
    id: 'nipple',
    title: 'Nipple check',
    subtitle: 'Look and gently squeeze',
    instruction:
      'Check for new inversion, crusting, or discharge. A little clear discharge when squeezed can be normal; blood or spontaneous leakage is not.',
    seconds: 30,
    camera: false,
    side: null,
    zones: [],
    zoneSeconds: 0,
  },
];

export const TOTAL_SECONDS = SELF_CHECK_STEPS.reduce((total, step) => total + step.seconds, 0);