import { describe, expect, it } from 'vitest';
import { healPartial, linkCitations, plainText, splitBlocks } from './markdown';

describe('linkCitations', () => {
  it('links [n] markers but leaves code and real links alone', () => {
    expect(linkCitations('See Section 482 [1] and [2].')).toBe(
      'See Section 482 [1](#cite-1) and [2](#cite-2).',
    );
    expect(linkCitations('Use `a[1]` here')).toBe('Use `a[1]` here');
    expect(linkCitations('A [link](http://x.test) and [3](http://y.test)')).toBe(
      'A [link](http://x.test) and [3](http://y.test)',
    );
    expect(linkCitations('```\nx[1]\n```\nthen [1]')).toBe('```\nx[1]\n```\nthen [1](#cite-1)');
  });
});

describe('splitBlocks', () => {
  it('splits at blank lines', () => {
    expect(splitBlocks('# A\n\npara one\n\npara two')).toEqual(['# A', 'para one', 'para two']);
  });

  it('keeps a code fence and an indented continuation together', () => {
    expect(splitBlocks('```\na\n\nb\n```\n\nafter')).toEqual(['```\na\n\nb\n```', 'after']);
    expect(splitBlocks('1. item\n\n    continued\n\n2. next')).toEqual([
      '1. item\n\n    continued',
      '2. next',
    ]);
  });

  it('keeps finished blocks identical while the last one grows', () => {
    const a = splitBlocks('first\n\nsecond par');
    const b = splitBlocks('first\n\nsecond paragraph');
    expect(a[0]).toBe(b[0]);
    expect(b[1]).toBe('second paragraph');
  });
});

describe('plainText', () => {
  it('strips Markdown for the screen-reader announcement', () => {
    expect(plainText('**Bold** and [a link](http://x.test) [1](#cite-1)')).toBe('Bold and a link');
  });
});

describe('healPartial', () => {
  it('closes an unfinished bold span while streaming', () => {
    expect(healPartial('is a **before')).toBe('is a **before**');
    expect(healPartial('is a **')).toBe('is a');
    expect(healPartial('is **done** now')).toBe('is **done** now');
    expect(healPartial('`a ** b`')).toBe('`a ** b`');
  });
});
