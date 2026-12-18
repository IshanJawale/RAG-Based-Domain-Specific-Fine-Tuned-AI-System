import { describe, expect, it } from 'vitest';
import { actSource, webSource } from '../test/fixtures';
import { badgeOf, evidenceNote, locationLine, relevance } from './sources';
import { timecode } from './format';

describe('sources', () => {
  it('maps a source to its badge and location line', () => {
    expect(badgeOf(actSource)).toBe('ACT');
    expect(badgeOf(webSource)).toBe('WEB');
    expect(badgeOf({ kind: 'court', type: 'SUPREME_COURT', title: 't' })).toBe('SC');
    expect(locationLine(actSource)).toBe('Section 482');
    expect(locationLine(webSource)).toBe('livelaw.in');
    expect(
      locationLine({
        kind: 'court',
        type: 'HIGH_COURT',
        title: 't',
        section: 'High Court of India',
      }),
    ).toBe('');
  });

  it('turns rerank scores into a 0..1 relevance', () => {
    const high = relevance(actSource) ?? 0;
    const low = relevance(webSource) ?? 1;
    expect(high).toBeGreaterThan(0.9);
    expect(low).toBeLessThan(0.5);
    expect(relevance({ kind: 'act', title: 't' })).toBeNull();
  });

  it('describes the evidence used', () => {
    expect(evidenceNote({ role: 'assistant', content: '', routing: { mode: 'hybrid' } })).toMatch(
      /live web/,
    );
    expect(evidenceNote({ role: 'assistant', content: '', routing: { mode: 'local' } })).toBeNull();
  });

  it('formats the HUD timecode', () => {
    expect(timecode(12.9)).toBe('00:00:12');
    expect(timecode(3671)).toBe('01:01:11');
  });
});
