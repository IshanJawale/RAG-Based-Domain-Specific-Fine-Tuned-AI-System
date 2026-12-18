import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { actSource, webSource } from '../test/fixtures';
import { SourceCard, citationText } from './SourceCard';

describe('SourceCard', () => {
  it('shows the badge, title, section and a relevance bar instead of the raw score', () => {
    render(
      <ol>
        <SourceCard source={actSource} index={0} />
      </ol>,
    );
    expect(screen.getByText('ACT')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Bharatiya Nagarik Suraksha Sanhita/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Section 482')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Relevance \d+ percent/ })).toBeInTheDocument();
    expect(screen.queryByText(/6\.41/)).toBeNull();
  });

  it('opens and closes the excerpt with Show excerpt', async () => {
    const user = userEvent.setup();
    render(
      <ol>
        <SourceCard source={actSource} index={0} />
      </ol>,
    );
    const toggle = screen.getByRole('button', { name: 'Show excerpt' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(/Direction for grant of bail/)).not.toBeVisible();
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Hide excerpt' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText(/Direction for grant of bail/)).toBeVisible();
  });

  it('opens the excerpt when a [n] marker highlights it', () => {
    const { rerender } = render(
      <ol>
        <SourceCard source={actSource} index={0} highlighted={false} />
      </ol>,
    );
    expect(screen.getByText(/Direction for grant of bail/)).not.toBeVisible();
    rerender(
      <ol>
        <SourceCard source={actSource} index={0} highlighted />
      </ol>,
    );
    expect(screen.getByText(/Direction for grant of bail/)).toBeVisible();
  });

  it('links web sources safely and copies a citation', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(
      <ol>
        <SourceCard source={webSource} index={1} />
        <SourceCard source={actSource} index={0} />
      </ol>,
    );
    const link = screen.getByRole('link', { name: /Anticipatory bail under BNSS/ });
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAttribute('target', '_blank');
    await user.click(screen.getByRole('button', { name: 'Copy citation for source 1' }));
    expect(writeText).toHaveBeenCalledWith(
      'Section 482, The Bharatiya Nagarik Suraksha Sanhita, 2023',
    );
    expect(citationText(webSource)).toBe('Anticipatory bail under BNSS');
  });
});
