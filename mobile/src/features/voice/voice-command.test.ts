/**
 * Run with: node --experimental-strip-types src/features/voice/voice-command.test.ts
 */
import { parseVoiceCommand, voiceCommandSummary, type VoicePerson } from './voice-command.ts';

let failures = 0;
const check = (name: string, condition: boolean) => {
  if (!condition) {
    failures += 1;
    console.error(`FAIL  ${name}`);
  } else {
    console.log(`ok    ${name}`);
  }
};

const people: VoicePerson[] = [
  { id: 'dad', name: 'Dad', relationType: 'father', importance: 5 },
  { id: 'mom', name: 'Mum', relationType: 'mother', importance: 4 },
  { id: 'sara', name: 'Sara', relationType: 'friend', importance: 3 },
];

const call = parseVoiceCommand(
  'Auxo, today I called my dad for 5 hours and it was pretty good',
  { people },
);
check('call is an interaction', call.kind === 'interaction');
if (call.kind === 'interaction') {
  check('call resolves Dad', call.personId === 'dad');
  check('call keeps the duration', call.durationMinutes === 300);
  check('call keeps the mood', call.mood === 8);
  check('call is confident enough to auto-log', call.confidence >= 0.9);
  check('call summary is readable', voiceCommandSummary(call).includes('5h'));
}

const text = parseVoiceCommand('I texted Sara for 20 minutes', { people });
check('text resolves Sara', text.kind === 'interaction' && text.channel === 'text');

const noPerson = parseVoiceCommand('I called my uncle for 10 minutes', { people });
check('unknown person lowers confidence', noPerson.kind === 'interaction' && noPerson.confidence < 0.7);

const sleep = parseVoiceCommand('I slept 7 and a half hours');
check('sleep parses half hours', sleep.kind === 'sleep' && sleep.hours === 7.5);
check('sleep is confident', sleep.kind === 'sleep' && sleep.confidence >= 0.9);

const windowed = parseVoiceCommand('I went to bed at 11 and woke up at 7');
check('sleep parses a bedtime window', windowed.kind === 'sleep' && windowed.hours === 8);

const water = parseVoiceCommand('I drank 500 ml of water');
check('water parses millilitres', water.kind === 'water' && water.ml === 500);
check('water is confident', water.kind === 'water' && water.confidence >= 0.9);

const glasses = parseVoiceCommand('I had two glasses of water');
check('water parses glasses', glasses.kind === 'water' && glasses.ml === 500);

const mood = parseVoiceCommand('I am feeling anxious today');
check('mood parses anxiety', mood.kind === 'mood' && mood.anxiety === 8);
check('anxious mood is lower', mood.kind === 'mood' && mood.mood <= 4);

const food = parseVoiceCommand('I had chicken and rice for lunch', {
  now: new Date(2026, 4, 1, 12, 0, 0),
});
check('food is a meal', food.kind === 'food' && food.meal === 'lunch');
check('food estimates calories', food.kind === 'food' && food.calories >= 400);
check('food is always an estimate', food.kind === 'food' && food.estimated === true);

const unknown = parseVoiceCommand('I had a good day');
check('small talk is not logged as food', unknown.kind === 'unknown');
check('unknown has a teaching reason', unknown.kind === 'unknown' && unknown.reason.includes('Try'));

const empty = parseVoiceCommand('   ');
check('empty speech is unknown', empty.kind === 'unknown');

if (failures > 0) {
  console.error(`\n${failures} voice-command test(s) failed`);
  process.exit(1);
}
console.log('\nvoice command parser: all checks passed');
