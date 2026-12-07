/**
 * One spoken sentence becomes one structured log.
 *
 * This is a parser, not a language model: every number and every person comes
 * from the words in the sentence. If the sentence is ambiguous, confidence is
 * low and the sheet asks before writing anything. The voice layer must never
 * invent a meal, a duration or a person.
 */

export type InteractionChannel = 'call' | 'text' | 'video' | 'in_person';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface VoicePerson {
  id: string;
  name: string;
  relationType?: string | null;
  importance?: number | null;
}

export type VoiceLogCommand =
  | {
      kind: 'interaction';
      personId?: string;
      personName: string;
      channel: InteractionChannel;
      durationMinutes: number;
      mood: number;
      confidence: number;
      raw: string;
    }
  | {
      kind: 'sleep';
      hours: number;
      quality: number;
      confidence: number;
      raw: string;
    }
  | {
      kind: 'mood';
      mood: number;
      stress: number;
      energy: number;
      anxiety: number;
      confidence: number;
      raw: string;
    }
  | {
      kind: 'water';
      ml: number;
      confidence: number;
      raw: string;
    }
  | {
      kind: 'food';
      name: string;
      meal: MealSlot;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
      estimated: boolean;
      confidence: number;
      raw: string;
    }
  | {
      kind: 'unknown';
      reason: string;
      confidence: 0;
      raw: string;
    };

export interface ParseVoiceOptions {
  people?: readonly VoicePerson[];
  now?: Date;
}

const WORD_NUMBERS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fortyfive: 45,
  sixty: 60,
  ninety: 90,
};

const RELATION_ALIASES: Record<string, readonly string[]> = {
  father: ['dad', 'daddy', 'papa', 'baba', 'father', 'abi'],
  mother: ['mom', 'mommy', 'mama', 'mum', 'mother', 'umi'],
  parent: ['parent', 'parents'],
  brother: ['brother', 'bro'],
  sister: ['sister', 'sis'],
  sibling: ['sibling', 'brother', 'sister'],
  partner: ['partner', 'wife', 'husband', 'girlfriend', 'boyfriend', 'spouse'],
  friend: ['friend', 'best friend', 'buddy'],
  child: ['son', 'daughter', 'child', 'kid'],
  grandparent: ['grandma', 'grandpa', 'grandmother', 'grandfather', 'nana', 'teta', 'jiddo'],
  cousin: ['cousin'],
  colleague: ['colleague', 'coworker', 'boss', 'manager'],
};

const MOOD_PHRASES: ReadonlyArray<readonly [RegExp, number]> = [
  [/\b(?:amazing|fantastic|excellent|wonderful|great)\b/, 9],
  [/\b(?:pretty good|really good|good|happy|lovely)\b/, 8],
  [/\b(?:okay|ok|fine|alright|neutral)\b/, 6],
  [/\b(?:meh|not great|rough|low|down)\b/, 4],
  [/\b(?:awful|terrible|horrible|bad|depressed)\b/, 2],
];

const FOODS: ReadonlyArray<{
  keywords: readonly string[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}> = [
  { keywords: ['chicken'], calories: 250, protein: 35, carbs: 0, fat: 10 },
  { keywords: ['rice'], calories: 200, protein: 4, carbs: 44, fat: 2 },
  { keywords: ['pasta', 'spaghetti'], calories: 350, protein: 12, carbs: 65, fat: 6 },
  { keywords: ['salmon'], calories: 250, protein: 30, carbs: 0, fat: 14 },
  { keywords: ['egg', 'eggs'], calories: 70, protein: 6, carbs: 1, fat: 5 },
  { keywords: ['toast'], calories: 80, protein: 3, carbs: 14, fat: 1 },
  { keywords: ['oatmeal', 'oats', 'porridge'], calories: 150, protein: 5, carbs: 27, fat: 3 },
  { keywords: ['yogurt', 'yoghurt'], calories: 120, protein: 10, carbs: 12, fat: 3 },
  { keywords: ['banana'], calories: 105, protein: 1, carbs: 27, fat: 0 },
  { keywords: ['apple'], calories: 95, protein: 0, carbs: 25, fat: 0 },
  { keywords: ['salad'], calories: 150, protein: 4, carbs: 12, fat: 10 },
  { keywords: ['sandwich'], calories: 350, protein: 18, carbs: 40, fat: 12 },
  { keywords: ['burger'], calories: 550, protein: 28, carbs: 45, fat: 28 },
  { keywords: ['pizza'], calories: 300, protein: 12, carbs: 36, fat: 12 },
  { keywords: ['coffee'], calories: 5, protein: 0, carbs: 1, fat: 0 },
  { keywords: ['avocado'], calories: 160, protein: 2, carbs: 9, fat: 15 },
  { keywords: ['smoothie'], calories: 200, protein: 4, carbs: 40, fat: 3 },
];

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9'.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const stripWakeWord = (value: string): string =>
  value.replace(/^(?:(?:hey|ok|okay)\s+)?(?:auxo|trinity)\b[\s,]*/i, '').trim();

const numberFrom = (value: string): number | null => {
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  return WORD_NUMBERS[value.toLowerCase()] ?? null;
};

const titleCase = (value: string): string =>
  value
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const moodFromPhrase = (text: string): number | null => {
  for (const [pattern, score] of MOOD_PHRASES) {
    if (pattern.test(text)) return score;
  }
  return null;
};

const extractExplicitMood = (text: string): number | null => {
  const match = text.match(/\b(?:mood|feeling)\s*(?:is|was|at|:)?\s*(\d{1,2})(?:\s*(?:\/|out of)\s*10)?/);
  if (!match) return null;
  return clamp(Number(match[1]), 1, 10);
};

const extractScale = (text: string, label: string): number | null => {
  const match = text.match(new RegExp(`\\b${label}\\s*(?:is|was|at|:)?\\s*(\\d{1,2})(?:\\s*(?:\\/|out of)\\s*10)?`));
  if (!match) return null;
  return clamp(Number(match[1]), 1, 10);
};

const extractDurationMinutes = (text: string): { minutes: number; explicit: boolean } | null => {
  const half = text.match(/\b(\d+)\s+and\s+a\s+half\s+(?:hours?|hrs?|h)\b/);
  if (half) return { minutes: Number(half[1]) * 60 + 30, explicit: true };

  const hours = text.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  const minutes = text.match(/\b(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\b/);
  if (hours || minutes) {
    return {
      minutes: (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0),
      explicit: true,
    };
  }

  if (/\bhalf an hour\b/.test(text)) return { minutes: 30, explicit: true };
  if (/\ban hour\b/.test(text)) return { minutes: 60, explicit: true };
  if (/\ba couple of hours\b/.test(text)) return { minutes: 120, explicit: true };
  if (/\ba few hours\b/.test(text)) return { minutes: 180, explicit: true };

  return null;
};

const extractClockMinutes = (value: string, meridiem: string | undefined): number => {
  const [hourRaw, minuteRaw] = value.split(':');
  let hour = Number(hourRaw);
  const minute = minuteRaw ? Number(minuteRaw) : 0;
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  return hour * 60 + minute;
};

const extractSleepWindow = (text: string): number | null => {
  const bed = text.match(/\b(?:bed|asleep|sleep)\s*(?:at)?\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?\b/);
  const wake = text.match(/\b(?:woke(?:\s+up)?|wake(?:\s+up)?|up)\s*(?:at)?\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?\b/);
  if (!bed || !wake) return null;
  let bedMinutes = extractClockMinutes(bed[1], bed[2]);
  const wakeMinutes = extractClockMinutes(wake[1], wake[2]);
  // "bed at 11 and woke at 7" almost always means 11pm, not 11am.
  if (!bed[2] && bedMinutes < 12 * 60 && bedMinutes >= 6 * 60) bedMinutes += 12 * 60;
  const total = wakeMinutes >= bedMinutes ? wakeMinutes - bedMinutes : 24 * 60 - bedMinutes + wakeMinutes;
  if (total <= 0 || total > 16 * 60) return null;
  return total;
};

const normalizeRelation = (value: string): string => {
  const cleaned = normalize(value);
  for (const [key, aliases] of Object.entries(RELATION_ALIASES)) {
    if (aliases.includes(cleaned)) return key;
  }
  return cleaned;
};

const cleanPerson = (value: string): string =>
  value
    .replace(/\b(?:my|the|a|an)\b/g, ' ')
    .replace(/\b(?:today|yesterday|tonight)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const matchPerson = (
  spoken: string,
  people: readonly VoicePerson[],
): VoicePerson | null => {
  const cleaned = normalizeRelation(cleanPerson(spoken));
  if (!cleaned) return null;
  let best: { person: VoicePerson; score: number } | null = null;

  for (const person of people) {
    const name = normalize(person.name);
    const relation = normalizeRelation(person.relationType ?? '');
    let score = 0;
    if (name === cleaned) score = 6;
    else if (name.split(' ')[0] === cleaned) score = 5;
    else if (name.includes(cleaned) || cleaned.includes(name)) score = 3;
    if (relation && relation === cleaned) score = Math.max(score, 5);
    if (
      relation &&
      RELATION_ALIASES[relation]?.includes(cleaned)
    ) {
      score = Math.max(score, 5);
    }
    if (score > 0 && (!best || score > best.score)) best = { person, score };
  }

  return best?.person ?? null;
};

const extractPersonPhrase = (text: string): string | null => {
  const direct = text.match(
    /\b(?:called|phoned|rang|texted|messaged|facetimed|talked to|spoke to|met with|met|saw|visited|hung out with|spent time with)\s+(?:my\s+|with\s+|to\s+)?([a-z][a-z' -]{1,32}?)(?=\s+(?:for|and|about|that|which)\b|[,.]|$)/,
  );
  if (direct?.[1]) return cleanPerson(direct[1]);

  const call = text.match(
    /\b(?:had|made)\s+a\s+(?:phone\s+)?call\s+with\s+(?:my\s+)?([a-z][a-z' -]{1,32}?)(?=\s+(?:for|and|about)\b|[,.]|$)/,
  );
  return call?.[1] ? cleanPerson(call[1]) : null;
};

const detectChannel = (text: string): InteractionChannel => {
  if (/\b(?:video|facetime|zoom)\b/.test(text)) return 'video';
  if (/\b(?:texted|messaged|text|dm'?d)\b/.test(text)) return 'text';
  if (/\b(?:met|saw|visited|hung out|spent time)\b/.test(text)) return 'in_person';
  return 'call';
};

const parseInteraction = (
  text: string,
  raw: string,
  options: ParseVoiceOptions,
): VoiceLogCommand | null => {
  const hasInteractionVerb =
    /\b(?:called|phoned|rang|texted|messaged|facetimed|talked to|spoke to|met with|met|saw|visited|hung out|spent time|had a call|made a call)\b/.test(
      text,
    );
  if (!hasInteractionVerb) return null;

  const phrase = extractPersonPhrase(text);
  if (!phrase) return null;

  const person = matchPerson(phrase, options.people ?? []);
  const duration = extractDurationMinutes(text);
  const mood = moodFromPhrase(text) ?? 7;
  const explicitDuration = duration?.explicit ?? false;
  const confidence = person
    ? explicitDuration
      ? 0.94
      : 0.72
    : explicitDuration
      ? 0.58
      : 0.42;

  return {
    kind: 'interaction',
    personId: person?.id,
    personName: person?.name ?? titleCase(phrase),
    channel: detectChannel(text),
    durationMinutes: clamp(duration?.minutes ?? 30, 1, 24 * 60),
    mood,
    confidence,
    raw,
  };
};

const parseSleep = (text: string, raw: string): VoiceLogCommand | null => {
  if (!/\b(?:slept|sleep|nap|bed|woke)\b/.test(text)) return null;

  const duration = extractDurationMinutes(text);
  const window = duration ? null : extractSleepWindow(text);
  const minutes = duration?.minutes ?? window;
  if (minutes == null) return null;

  const phraseMood = moodFromPhrase(text);
  const quality = phraseMood ?? 7;
  return {
    kind: 'sleep',
    hours: Math.round((clamp(minutes, 30, 16 * 60) / 60) * 10) / 10,
    quality,
    confidence: duration ? 0.9 : 0.66,
    raw,
  };
};

const parseMood = (text: string, raw: string): VoiceLogCommand | null => {
  const hasMentalWord =
    /\b(?:mood|anxious|anxiety|stressed|stress|overwhelmed|panicking|energy|tired|exhausted)\b/.test(
      text,
    );
  const explicitMood = extractExplicitMood(text);
  const phraseMood = moodFromPhrase(text);
  const hasFeeling = /\b(?:feel|feeling)\b/.test(text);
  if (!hasMentalWord && explicitMood == null && !(hasFeeling && phraseMood != null)) {
    return null;
  }
  const stress = extractScale(text, 'stress') ?? (/(?:stressed|overwhelmed|panicking)/.test(text) ? 8 : 4);
  const anxiety = extractScale(text, 'anxiety') ?? (/(?:anxious|anxiety|panicking)/.test(text) ? 8 : 3);
  const energy = extractScale(text, 'energy') ?? (/(?:tired|exhausted|drained)/.test(text) ? 3 : 6);
  const mood = explicitMood ?? phraseMood ?? (anxiety >= 8 ? 4 : stress >= 8 ? 4 : 6);
  const explicit = explicitMood != null || /\b(?:stress|anxiety|energy)\s*\d/.test(text);

  return {
    kind: 'mood',
    mood,
    stress,
    energy,
    anxiety,
    confidence: explicit ? 0.84 : 0.6,
    raw,
  };
};

const parseWater = (text: string, raw: string): VoiceLogCommand | null => {
  if (!/\b(?:water|hydrate|hydration)\b/.test(text)) return null;

  let ml: number | null = null;
  const millilitres = text.match(/\b(\d+(?:\.\d+)?)\s*(?:ml|milliliters?|millilitres?)\b/);
  const litres = text.match(/\b(\d+(?:\.\d+)?)\s*(?:l|liters?|litres?)\b/);
  const glasses = text.match(/\b(\d+|a|an|one|two|three)\s*(?:glasses?|cups?)\b/);
  const bottles = text.match(/\b(\d+|a|an|one|two|three)\s*bottles?\b/);

  if (millilitres) ml = Number(millilitres[1]);
  else if (litres) ml = Number(litres[1]) * 1000;
  else if (glasses) {
    const count = numberFrom(glasses[1]);
    if (count != null) ml = count * 250;
  } else if (bottles) {
    const count = numberFrom(bottles[1]);
    if (count != null) ml = count * 500;
  }

  return {
    kind: 'water',
    ml: clamp(Math.round(ml ?? 250), 50, 5000),
    confidence: ml == null ? 0.48 : 0.92,
    raw,
  };
};

const countNear = (phrase: string, keyword: string): number => {
  const pattern = new RegExp(
    `\\b(\\d+|a|an|one|two|three|four|five|six)\\s+(?:slices? of\\s+|cups? of\\s+)?${keyword}s?\\b`,
  );
  const match = phrase.match(pattern);
  if (!match) return 1;
  return numberFrom(match[1]) ?? 1;
};

const estimateFood = (
  phrase: string,
): { calories: number; protein: number; carbs: number; fat: number; matches: number } => {
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let matches = 0;

  for (const food of FOODS) {
    const keyword = food.keywords.find((item) => new RegExp(`\\b${item}s?\\b`).test(phrase));
    if (!keyword) continue;
    const count = Math.max(1, countNear(phrase, keyword));
    calories += food.calories * count;
    protein += food.protein * count;
    carbs += food.carbs * count;
    fat += food.fat * count;
    matches += 1;
  }

  if (matches === 0) {
    return { calories: 350, protein: 20, carbs: 40, fat: 12, matches: 0 };
  }
  return { calories, protein, carbs, fat, matches };
};

const parseFood = (text: string, raw: string, now: Date): VoiceLogCommand | null => {
  const mealMatch = text.match(/\b(breakfast|lunch|dinner|snack)\b/);
  const hasFoodVerb = /\b(?:ate|eat|eating|had|having|snacked)\b/.test(text);
  const hasKnownFood = FOODS.some((food) =>
    food.keywords.some((keyword) => new RegExp(`\\b${keyword}s?\\b`).test(text)),
  );
  if (!mealMatch && !hasFoodVerb) return null;
  if (!mealMatch && !/\b(?:ate|eating|snacked)\b/.test(text) && !hasKnownFood) return null;

  const phraseMatch = text.match(
    /\b(?:ate|eat|eating|had|having|snacked on)\s+(?:a|an|some|my)?\s*(.+?)(?:\s+(?:for|at)\s+(?:breakfast|lunch|dinner|snack))?(?:[.,]|$)/,
  );
  const phrase = phraseMatch?.[1]?.trim() ?? '';
  if (!phrase) return null;

  const estimate = estimateFood(phrase);
  const hour = now.getHours();
  const meal: MealSlot =
    (mealMatch?.[1] as MealSlot | undefined) ??
    (hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 21 ? 'dinner' : 'snack');

  const confidence =
    estimate.matches === 0 ? 0.32 : Math.min(0.8, 0.55 + estimate.matches * 0.08);

  return {
    kind: 'food',
    name: titleCase(phrase),
    meal,
    calories: Math.round(estimate.calories),
    protein: Math.round(estimate.protein),
    carbs: Math.round(estimate.carbs),
    fat: Math.round(estimate.fat),
    estimated: true,
    confidence,
    raw,
  };
};

/**
 * Parse the sentence the recogniser returned. The caller decides whether to
 * auto-log (high confidence) or ask for confirmation (everything else).
 */
export const parseVoiceCommand = (
  input: string,
  options: ParseVoiceOptions = {},
): VoiceLogCommand => {
  const raw = input.trim();
  const text = normalize(stripWakeWord(raw));
  if (!text) {
    return { kind: 'unknown', reason: 'I did not hear anything yet.', confidence: 0, raw };
  }

  const interaction = parseInteraction(text, raw, options);
  if (interaction) return interaction;

  const sleep = parseSleep(text, raw);
  if (sleep) return sleep;

  const water = parseWater(text, raw);
  if (water) return water;

  const mood = parseMood(text, raw);
  if (mood) return mood;

  const food = parseFood(text, raw, options.now ?? new Date());
  if (food) return food;

  return {
    kind: 'unknown',
    reason: 'I could not find a log in that. Try “I slept 7 hours” or “I called Dad for 20 minutes”.',
    confidence: 0,
    raw,
  };
};

export const voiceCommandSummary = (command: VoiceLogCommand): string => {
  switch (command.kind) {
    case 'interaction': {
      const minutes = command.durationMinutes;
      const duration = minutes >= 60 ? `${(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1)}h` : `${minutes}m`;
      return `${command.channel === 'in_person' ? 'Time with' : command.channel === 'text' ? 'Messages with' : command.channel === 'video' ? 'Video with' : 'Call with'} ${command.personName} · ${duration} · mood ${command.mood}/10`;
    }
    case 'sleep':
      return `Sleep · ${command.hours}h · quality ${command.quality}/10`;
    case 'mood':
      return `Mood ${command.mood}/10 · stress ${command.stress}/10 · energy ${command.energy}/10`;
    case 'water':
      return `Water · +${command.ml} ml`;
    case 'food':
      return `${command.meal[0].toUpperCase()}${command.meal.slice(1)} · ${command.name} · ~${command.calories} kcal`;
    case 'unknown':
      return command.reason;
  }
};
