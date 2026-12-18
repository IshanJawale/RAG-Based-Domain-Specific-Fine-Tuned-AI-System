// Pure helpers for the answer renderer: citation markers and block splitting.

/** `[2]` becomes a link to `#cite-2`, which the renderer turns into a button. Code is left alone. */
export function linkCitations(text: string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map((part, i) =>
      i % 2 === 1 ? part : part.replace(/\[(\d{1,2})\](?!\(|:)/g, '[$1](#cite-$1)'),
    )
    .join('');
}

/**
 * Split Markdown into top-level blocks at blank lines, so finished blocks can be memoised while the last one
 * grows. A blank line inside a code fence, or before an indented continuation line, does not split.
 */
export function splitBlocks(text: string): string[] {
  const lines = text.split('\n');
  const blocks: string[] = [];
  let current: string[] = [];
  let fence = false;
  const flush = () => {
    if (current.length) blocks.push(current.join('\n'));
    current = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (!fence && line.trim() === '' && !/^\s*(```|~~~)/.test(line)) {
      let j = i + 1;
      while (j < lines.length && (lines[j] ?? '').trim() === '') j++;
      const next = lines[j] ?? '';
      if (j >= lines.length || !/^[ \t]/.test(next)) {
        flush();
        continue;
      }
    }
    current.push(line);
  }
  flush();
  return blocks;
}

/** Plain text of one Markdown block, for the screen-reader announcement. */
export function plainText(block: string): string {
  return block
    .replace(/\[(\d{1,2})\]\(#cite-\d+\)/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_`>|~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The last block while it is still being written: close an open `**` so it never shows as raw asterisks. */
export function healPartial(block: string): string {
  const withoutCode = block.replace(/```[\s\S]*?(```|$)|`[^`\n]*`?/g, '');
  const open = (withoutCode.match(/\*\*/g) ?? []).length % 2 === 1;
  if (!open) return block;
  return /\*\*\s*$/.test(block) ? block.replace(/\s*\*\*\s*$/, '') : `${block}**`;
}
