/**
 * Care pathways are the "who can help" layer above health signals.
 *
 * They are deliberately not a symptom checker and not a diagnosis. Each entry
 * describes the safest first setting, the red flags that jump the queue, and
 * the questions worth taking to a visit. A clinician must sign each pathway
 * off before it is treated as released guidance.
 *
 * Keep this file pure: no React, no network, no date logic. The UI and the
 * future signal engine both read the same source of truth.
 */

export type CareUrgency = 'routine' | 'same_day' | 'emergency';

export type CareReviewStatus = 'draft' | 'clinically_reviewed';

export interface CarePathway {
  id: string;
  /** Short label used on the index card. */
  title: string;
  /** The specialty a user would recognise. */
  specialty: string;
  /** Two-letter code for the compact card badge. */
  code: string;
  summary: string;
  urgency: CareUrgency;
  firstContact: string;
  specialistIf: string;
  redFlags: string[];
  questions: string[];
  bring: string[];
  source: string;
  reviewStatus: CareReviewStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  version: number;
}

const DRAFT_SOURCE = 'Draft referral criteria; local guidance and clinical review win.';

export const CARE_PATHWAYS: readonly CarePathway[] = [
  {
    id: 'cardiology',
    title: 'Heart & circulation',
    specialty: 'Cardiology',
    code: 'HR',
    summary: 'Palpitations, blood pressure, chest symptoms and family risk.',
    urgency: 'routine',
    firstContact: 'Primary care',
    specialistIf:
      'Symptoms persist, an ECG or heart test is abnormal, or there is known structural heart disease.',
    redFlags: [
      'Chest pain or pressure, especially with sweating, nausea or breathlessness',
      'Fainting or near-fainting, or palpitations with dizziness',
      'Severe breathlessness at rest or sudden swelling',
    ],
    questions: [
      'Do my blood pressure readings need treatment, or should we keep watching them?',
      'Is this irregular rhythm reading worth an ECG?',
      'Does my family history change when I should be checked?',
    ],
    bring: [
      'Home blood pressure and heart-rate readings',
      'A list of medicines, supplements and caffeine intake',
      'Any family history of early heart disease',
    ],
    source: DRAFT_SOURCE,
    reviewStatus: 'draft',
    reviewedBy: null,
    reviewedAt: null,
    version: 1,
  },
  {
    id: 'psychiatry',
    title: 'Mood, anxiety & sleep',
    specialty: 'Psychiatry',
    code: 'PS',
    summary: 'Persistent low mood, panic, functional drop and medication questions.',
    urgency: 'routine',
    firstContact: 'Therapy or primary care',
    specialistIf:
      'Symptoms are severe or recurrent, daily life is badly affected, medication is being considered, or pregnancy/postpartum care is involved.',
    redFlags: [
      'Thoughts of suicide with a plan or intent',
      'Hearing or seeing things others do not, or losing touch with reality',
      'Very little sleep with racing thoughts and unusually risky behaviour',
    ],
    questions: [
      'Is this something therapy can help with first?',
      'Do I need a medication review, or a psychiatrist?',
      'What should I do if the crisis gets worse before the appointment?',
    ],
    bring: [
      'A two-week mood and sleep log',
      'Current medicines and any previous mental-health treatment',
      'The phone number of someone who can stay with you if things worsen',
    ],
    source: DRAFT_SOURCE,
    reviewStatus: 'draft',
    reviewedBy: null,
    reviewedAt: null,
    version: 1,
  },
  {
    id: 'ophthalmology',
    title: 'Eyes & vision',
    specialty: 'Ophthalmology',
    code: 'EY',
    summary: 'Vision change, flashes or floaters, diabetes and glaucoma risk.',
    urgency: 'routine',
    firstContact: 'Optometry',
    specialistIf:
      'There is diabetes, glaucoma risk, eye pain or inflammation, or a medical eye disease that needs an ophthalmologist.',
    redFlags: [
      'Sudden loss of vision, or a curtain or shadow across the vision',
      'New flashes with a shower of floaters',
      'Eye pain, chemical injury or trauma',
    ],
    questions: [
      'Do I need a routine eye exam or a medical retina check?',
      'Does diabetes or my family history change the interval?',
      'Are these flashes and floaters something to check today?',
    ],
    bring: [
      'Glasses or contact lens prescription',
      'A list of medicines, including diabetes medicines',
      'Any previous eye scans or letters',
    ],
    source: DRAFT_SOURCE,
    reviewStatus: 'draft',
    reviewedBy: null,
    reviewedAt: null,
    version: 1,
  },
  {
    id: 'gynecology',
    title: 'Cycles & hormones',
    specialty: 'Gynecology',
    code: 'GY',
    summary: 'Irregular cycles, heavy or painful periods and fertility questions.',
    urgency: 'routine',
    firstContact: 'Primary care or gynecology',
    specialistIf:
      'Cycles stay irregular, pain or bleeding affects daily life, fertility is a concern, or hormone labs are abnormal.',
    redFlags: [
      'Pregnancy with pain or bleeding',
      'Fever with severe pelvic pain',
      'Heavy bleeding with dizziness or fainting',
    ],
    questions: [
      'Could my cycle pattern be hormone-related?',
      'Do I need an ultrasound or hormone tests?',
      'Which options fit my fertility plans?',
    ],
    bring: [
      'Six months of cycle dates and flow',
      'Pain scores and any bleeding between periods',
      'Pregnancy tests or hormone labs already done',
    ],
    source: DRAFT_SOURCE,
    reviewStatus: 'draft',
    reviewedBy: null,
    reviewedAt: null,
    version: 1,
  },
  {
    id: 'gastroenterology',
    title: 'Digestion & gut',
    specialty: 'Gastroenterology',
    code: 'GI',
    summary: 'Reflux, chronic diarrhoea, weight loss and blood in the stool.',
    urgency: 'routine',
    firstContact: 'Primary care',
    specialistIf:
      'Symptoms persist, there is bleeding or weight loss, or coeliac and inflammatory tests point further.',
    redFlags: [
      'Vomiting blood, or black tarry stool',
      'Severe or persistent abdominal pain',
      'Trouble swallowing or food coming back up',
    ],
    questions: [
      'Do my symptoms need a stool test or coeliac screen?',
      'Is an endoscopy or colonoscopy worth discussing?',
      'What should I change while we wait for tests?',
    ],
    bring: [
      'A two-week food and symptom diary',
      'Any stool or blood test results',
      'A family history of bowel or liver disease',
    ],
    source: DRAFT_SOURCE,
    reviewStatus: 'draft',
    reviewedBy: null,
    reviewedAt: null,
    version: 1,
  },
  {
    id: 'neurology',
    title: 'Head & nerves',
    specialty: 'Neurology',
    code: 'NE',
    summary: 'Recurrent headaches, migraine, numbness, weakness and seizures.',
    urgency: 'routine',
    firstContact: 'Primary care',
    specialistIf:
      'Migraines stay uncontrolled, numbness or weakness persists, or there is a known neurological condition.',
    redFlags: [
      'Face, arm or speech changes — call emergency services',
      'Sudden worst-ever headache',
      'A first seizure, or new weakness or confusion',
    ],
    questions: [
      'Is this migraine, or does it need brain imaging?',
      'Do my symptoms fit a nerve or migraine pattern?',
      'Which preventive treatment is worth discussing?',
    ],
    bring: [
      'A headache diary with triggers and medicines used',
      'Any previous scans or neurology letters',
      'A description of the first time the symptom happened',
    ],
    source: DRAFT_SOURCE,
    reviewStatus: 'draft',
    reviewedBy: null,
    reviewedAt: null,
    version: 1,
  },
  {
    id: 'dermatology',
    title: 'Skin, hair & nails',
    specialty: 'Dermatology',
    code: 'DR',
    summary: 'A changing mole, persistent rash, severe acne and hair loss.',
    urgency: 'routine',
    firstContact: 'Dermatology',
    specialistIf:
      'A lesion is changing or bleeding, a rash does not settle, or acne or hair loss is affecting daily life.',
    redFlags: [
      'A mole that is changing quickly, bleeding or not healing',
      'A rapidly spreading painful rash with fever',
      'Swelling of the lips or tongue with breathing trouble',
    ],
    questions: [
      'Does this lesion need a biopsy or a photo record?',
      'Is this rash linked to a medicine or an allergy?',
      'What is the next step if the first treatment does not work?',
    ],
    bring: [
      'Dated photos of the lesion or rash',
      'A list of medicines, creams and supplements',
      'Any family history of skin cancer',
    ],
    source: DRAFT_SOURCE,
    reviewStatus: 'draft',
    reviewedBy: null,
    reviewedAt: null,
    version: 1,
  },
  {
    id: 'sleep',
    title: 'Sleep & breathing',
    specialty: 'Sleep medicine',
    code: 'SL',
    summary: 'Snoring, witnessed pauses, daytime sleepiness and resistant insomnia.',
    urgency: 'routine',
    firstContact: 'Primary care',
    specialistIf:
      'Apnoea is suspected, daytime sleepiness is dangerous, or insomnia has not responded to first-line care.',
    redFlags: [
      'Falling asleep while driving or at work',
      'Breathlessness at rest, or waking gasping',
      'Chest pain or fainting during sleep symptoms',
    ],
    questions: [
      'Do I need a sleep study for apnoea?',
      'Is this insomnia better treated with CBT-I first?',
      'Could a medicine or my weight be making it worse?',
    ],
    bring: [
      'Bedtime, wake time and wake-ups for two weeks',
      'A bed partner’s account of snoring or pauses',
      'Any home sleep app or oxygen readings',
    ],
    source: DRAFT_SOURCE,
    reviewStatus: 'draft',
    reviewedBy: null,
    reviewedAt: null,
    version: 1,
  },
] as const;

export const carePathwayById = (id: string): CarePathway | undefined =>
  CARE_PATHWAYS.find((pathway) => pathway.id === id);

export const careUrgencyLabel = (urgency: CareUrgency): string => {
  if (urgency === 'emergency') return 'Emergency';
  if (urgency === 'same_day') return 'Same day';
  return 'Routine';
};

export const careReviewLabel = (pathway: CarePathway): string =>
  pathway.reviewStatus === 'clinically_reviewed' ? 'Clinically reviewed' : 'Clinical review pending';
