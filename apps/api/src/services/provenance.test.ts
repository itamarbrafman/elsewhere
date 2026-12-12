import { describe, expect, it } from 'vitest';
import { cleanModelText, isSupportedByEvidence } from './provenance.js';

const evidence = ['We reached the platform as the last train pulled away. Nobody admitted whose fault it was.'];

describe('isSupportedByEvidence', () => {
  it('accepts the user’s own words, including small changes of tense', () => {
    expect(isSupportedByEvidence('We reach the platform as the last train pulls away.', evidence)).toBe(true);
    expect(isSupportedByEvidence('Nobody admits whose fault it was.', evidence)).toBe(true);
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
