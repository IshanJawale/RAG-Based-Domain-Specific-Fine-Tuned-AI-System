// Answer text. react-markdown builds React elements (no innerHTML) and rehype-sanitize strips anything
// outside a small allow-list on top of that. Citation markers like [2] become buttons that point at the
// matching authority card.
import { memo, useMemo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeSanitize, { defaultSchema, type Options as SanitizeOptions } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { linkCitations, plainText, healPartial, splitBlocks } from '../lib/markdown';

const FORBIDDEN = new Set(['img', 'input', 'svg', 'math', 'style', 'form', 'button', 'iframe']);
const schema: SanitizeOptions = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter((t) => !FORBIDDEN.has(t)),
  protocols: { ...defaultSchema.protocols, href: ['http', 'https', 'mailto'] },
};

const rehypePlugins = [[rehypeSanitize, schema]] as NonNullable<
  React.ComponentProps<typeof ReactMarkdown>['rehypePlugins']
>;
const remarkPlugins = [remarkGfm];

function makeComponents(onCite: ((n: number) => void) | undefined): Components {
  return {
    a({ href, children }) {
      if (href?.startsWith('#cite-')) {
        const n = Number(href.slice(6));
        return (
          <button
            type="button"
            className="cite"
            aria-label={`Source ${n}`}
            onClick={() => onCite?.(n)}
          >
            {n}
          </button>
        );
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },
    table({ children }) {
      return (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable table: keyboard users must reach it
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
          <table>{children}</table>
        </div>
      );
    },
    th({ children }) {
      return <th scope="col">{children}</th>;
    },
  };
}

const Block = memo(function Block({ text, components }: { text: string; components: Components }) {
  return (
    <ReactMarkdown
      remarkPlugins={remarkPlugins}
      rehypePlugins={rehypePlugins}
      components={components}
      skipHtml
    >
      {text}
    </ReactMarkdown>
  );
});

interface Props {
  text: string;
  streaming?: boolean;
  onCite?: (n: number) => void;
}

export function Markdown({ text, streaming = false, onCite }: Props) {
  const components = useMemo(() => makeComponents(onCite), [onCite]);
  const blocks = useMemo(() => splitBlocks(linkCitations(text)), [text]);
  // Screen readers hear one paragraph at a time: the last finished block, never the token stream.
  const announce = streaming && blocks.length > 1 ? plainText(blocks[blocks.length - 2] ?? '') : '';
  return (
    <div className={`prose${streaming ? ' prose--streaming' : ''}`} aria-busy={streaming}>
      <div className="sr-only" aria-live="polite">
        {announce}
      </div>
      <div>
        {blocks.map((b, i) => (
          <Block
            key={i}
            text={streaming && i === blocks.length - 1 ? healPartial(b) : b}
            components={components}
          />
        ))}
        {streaming ? <span className="cursor" aria-hidden="true" /> : null}
      </div>
    </div>
  );
}
