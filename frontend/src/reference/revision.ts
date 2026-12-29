import type { Revision } from '../api';
import { sheets } from './index';

export type Sheet = (typeof sheets)[number];
export const blank: Revision = {
  status: 'New',
  difficulty: 'Unset',
  priority: 'Normal',
  minutes: 0,
  notes: '',
  mistakes: '',
  started: '',
  reviews: [],
  attempts: 0,
  correct: 0,
  wrong: [],
};
export const intervals = [1, 3, 7, 15, 30];
export const due = (start: string, step: number) =>
  !start || step >= intervals.length
    ? ''
    : new Date(Date.parse(start) + intervals[step] * 86400000).toISOString().slice(0, 10);
export const todayISO = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
export const label = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

interface Question {
  prompt: string;
  choices: string[];
  answer: number;
  explanation: string;
  source?: string;
}

const projectile: Question[] = [
  {
    prompt:
      'A ball is projected at 20 m/s, 30° above horizontal. It lands at launch height. With g = 10 m/s² and no drag, how long is it airborne?',
    choices: ['1 s', '2 s', '3.46 s', '4 s'],
    answer: 1,
    explanation:
      'Vertical speed starts at 20 sin 30° = 10 m/s. It takes 1 s to reach the top and another 1 s to return. The horizontal component does not set flight time.',
  },
  {
    prompt:
      'A projectile leaves the ground at 280 m/s, 30° above horizontal. What height does it reach above launch level? Ignore drag and use g = 9.8 m/s².',
    choices: ['500 m', '2,000 m', '1,000 m', '4,000 m'],
    answer: 2,
    explanation:
      'The initial vertical component is 140 m/s. H = 140²/(2 × 9.8) = 1,000 m. Square the entire vertical component.',
    source: 'NEET 2023 · adapted',
  },
  {
    prompt:
      'Two balls return to their launch level after the same time. One was thrown vertically and one at an angle. Neglect drag. What is the ratio of their maximum heights?',
    choices: ['1 : 1', '2 : 1', '1 : 2', 'It depends on the angle'],
    answer: 0,
    explanation:
      'Equal flight times imply equal initial vertical speeds. Substituting uᵧ = gT/2 into H = uᵧ²/(2g) gives H = gT²/8 for both.',
    source: 'NEET 2017 · adapted',
  },
];

export function questions(sheet: Sheet): Question[] {
  if (sheet.id === 'keph-3-9') return projectile;
  const others = sheets
    .filter(
      (s) =>
        s.book === sheet.book &&
        s.id !== sheet.id &&
        s.name !== sheet.name &&
        s.summary !== sheet.summary,
    )
    .sort((a, b) => Math.abs(a.chapter - sheet.chapter) - Math.abs(b.chapter - sheet.chapter));
  const answer = (sheet.chapter + sheet.number) % 4;
  const choices = others.slice(0, 3).map((s) => s.summary);
  choices.splice(answer, 0, sheet.summary);
  const result: Question[] = [
    {
      prompt: `Which summary matches “${sheet.name}” in ${sheet.title}?`,
      choices,
      answer,
      explanation: sheet.summary,
    },
  ];
  if (sheet.recall) {
    const facts = others
      .filter((s) => s.recall && s.recall !== sheet.recall)
      .slice(0, 3)
      .map((s) => s.recall);
    const index = (answer + 2) % 4;
    facts.splice(index, 0, sheet.recall);
    result.push({
      prompt: `Which reference line belongs to “${sheet.name}”?`,
      choices: facts,
      answer: index,
      explanation: sheet.recall,
    });
  }
  return result;
}

export function guidance(sheet: Sheet) {
  if (sheet.id === 'keph-3-9')
    return [
      'Split the launch speed into u cos θ and u sin θ. At equal heights, complementary angles give equal ranges.',
      'At the top only vertical velocity is zero. Acceleration is still g downward. Do not use the equal-height flight time for a launch off a cliff.',
    ];
  if (sheet.book.startsWith('Physics'))
    return [
      'Sketch the situation, choose positive directions and check both sides of the equation in SI units.',
      'Matching units do not prove a formula applies. State the physical assumptions first.',
    ];
  if (sheet.book.startsWith('Chemistry'))
    return [
      'Write the relation or reaction from memory. Label units, reagents and conditions before checking it.',
      'Check whether a rule holds generally or only for a particular temperature, concentration or functional group.',
    ];
  return [
    'Draw a labelled example or sequence from memory, then compare it with the key terms in this sheet.',
    'Watch for qualifiers such as “only” and “always”. Find an exception before accepting an absolute statement.',
  ];
}
