import { describe, expect, it } from 'vitest';
import {
  checkCertainty,
  cleanModelText,
  isElicited,
  isQuotedInEvidence,
  isSupportedByEvidence,
  matchesRemoved,
  unsuppliedNames,
} from './provenance.js';

const evidence = ['We reached the platform as the last train pulled away. Nobody admitted whose fault it was.'];

describe('isSupportedByEvidence', () => {
  it('accepts the user’s own words, including small changes of tense', () => {
    expect(isSupportedByEvidence('We reach the platform as the last train pulls away.', evidence)).toBe(true);
    expect(isSupportedByEvidence('Nobody admits whose fault it was.', evidence)).toBe(true);
  });

  it('matches different endings of the same word', () => {
    expect(isSupportedByEvidence('She gives you pieces.', ['She kept giving me pieces.'])).toBe(true);
  });

  it('rejects lines that add new facts', () => {
    expect(isSupportedByEvidence('Maya says she is moving to London for a design job.', evidence)).toBe(false);
    expect(isSupportedByEvidence('', evidence)).toBe(false);
  });

  it('works for non-Latin text', () => {
    expect(isSupportedByEvidence('הרכבת האחרונה יצאה מהרציף', ['הגענו לרציף בדיוק כשהרכבת האחרונה יצאה מהרציף'])).toBe(true);
  });
});

describe('cleanModelText', () => {
  it('removes labels and memory ids the model copied into the text', () => {
    expect(cleanModelText('Noa slept in the back seat. (remembered)')).toBe('Noa slept in the back seat.');
    expect(cleanModelText('About the hour in the car (f703f56b-a244-47c5-9997-4febcbdd5cfb): what was said?')).toBe('About the hour in the car: what was said?');
    expect(cleanModelText('(imagined)')).toBe('');
  });
});

describe('checkCertainty', () => {
  const told = ['We sat on the steps outside the bakery. Maybe it was raining, I am not sure. Grandma gave me her coat.'];

  it('keeps a remembered line the user stated plainly', () => {
    expect(checkCertainty('Grandma gives you her coat.', 'remembered', told)).toBe('remembered');
  });

  it('downgrades a remembered line backed only by a hedged sentence to hazy', () => {
    expect(checkCertainty('It was raining.', 'remembered', told)).toBe('hazy');
  });

  it('downgrades remembered and hazy lines the user never said to imagined', () => {
    expect(checkCertainty('A tram rattles past toward the harbour.', 'remembered', told)).toBe('imagined');
    expect(checkCertainty('A tram rattles past toward the harbour.', 'hazy', told)).toBe('imagined');
  });

  it('never promotes an imagined line', () => {
    expect(checkCertainty('Grandma gives you her coat.', 'imagined', told)).toBe('imagined');
  });
});

describe('isElicited', () => {
  it('marks details that only the director’s questions brought back', () => {
    const memory = ['We sat on the steps outside the bakery.'];
    const answers = ['The bread smelled of burnt sugar.'];
    expect(isElicited('The bread smells of burnt sugar.', memory, answers)).toBe(true);
    expect(isElicited('You sit on the bakery steps.', memory, answers)).toBe(false);
  });
});

describe('isQuotedInEvidence', () => {
  it('accepts only words the user gave word for word', () => {
    const told = ['She said “keep it, you need it more than I do” and walked off.'];
    expect(isQuotedInEvidence('Keep it, you need it more than I do.', told)).toBe(true);
    expect(isQuotedInEvidence('Keep it, darling.', told)).toBe(false);
  });
});

describe('matchesRemoved', () => {
  const removed = ['A dog barks somewhere down the street.'];

  it('catches the removed line and light rewordings of it', () => {
    expect(matchesRemoved('A dog barks somewhere down the street.', removed)).toBe(true);
    expect(matchesRemoved('Somewhere down the street, a dog barked.', removed)).toBe(true);
  });

  it('leaves unrelated lines alone', () => {
    expect(matchesRemoved('The street is quiet and wet.', removed)).toBe(false);
  });
});

describe('unsuppliedNames', () => {
  it('flags names, places and numbers the user never gave', () => {
    const told = ['Maya said she had accepted a job overseas.'];
    expect(unsuppliedNames('Maya said she was moving to London in 2020.', told)).toEqual(['London', '2020']);
    expect(unsuppliedNames('What was Maya wearing?', told)).toEqual([]);
  });
});
