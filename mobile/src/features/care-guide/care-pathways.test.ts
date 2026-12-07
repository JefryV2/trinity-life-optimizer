/**
 * Run with: node --experimental-strip-types src/features/care-guide/care-pathways.test.ts
 */
import {
  CARE_PATHWAYS,
  carePathwayById,
  careReviewLabel,
  careUrgencyLabel,
} from './care-pathways.ts';

let failures = 0;
const check = (name: string, condition: boolean) => {
  if (!condition) {
    failures += 1;
    console.error(`FAIL  ${name}`);
  } else {
    console.log(`ok    ${name}`);
  }
};

check('there are eight pathways', CARE_PATHWAYS.length === 8);
check('ids are unique', new Set(CARE_PATHWAYS.map((pathway) => pathway.id)).size === CARE_PATHWAYS.length);
check('every pathway has a first contact', CARE_PATHWAYS.every((pathway) => pathway.firstContact.trim().length > 0));
check('every pathway has red flags', CARE_PATHWAYS.every((pathway) => pathway.redFlags.length >= 3));
check('every pathway has questions', CARE_PATHWAYS.every((pathway) => pathway.questions.length >= 3));
check('every pathway has a source', CARE_PATHWAYS.every((pathway) => pathway.source.trim().length > 0));
check('every draft is marked as pending', CARE_PATHWAYS.every((pathway) => careReviewLabel(pathway) === 'Clinical review pending'));
check('cardiology is reachable', carePathwayById('cardiology')?.specialty === 'Cardiology');
check('unknown ids return undefined', carePathwayById('no-such-pathway') === undefined);
check('routine label is readable', careUrgencyLabel('routine') === 'Routine');
check('same-day label is readable', careUrgencyLabel('same_day') === 'Same day');
check(
  'every pathway tells the user what to bring',
  CARE_PATHWAYS.every((pathway) => pathway.bring.length >= 3),
);
check(
  'no pathway claims to diagnose',
  CARE_PATHWAYS.every((pathway) => !/you have|diagnos(e|is)\b/i.test(pathway.summary)),
);

if (failures > 0) {
  console.error(`\n${failures} care-pathway test(s) failed`);
  process.exit(1);
}
console.log('\ncare pathways: all checks passed');
