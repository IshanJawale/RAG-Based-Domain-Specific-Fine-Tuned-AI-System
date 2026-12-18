import { DomainArt, type ArtKey } from './art';
import { useInView } from './art/common';

/** A domain's artwork as the full-bleed background of a scene, paused while the scene is offscreen. */
export function Backdrop({ domain, className = '' }: { domain: ArtKey; className?: string }) {
  const [ref, inView] = useInView<HTMLDivElement>('160px');
  return (
    <div ref={ref} className={`backdrop ${className}`} aria-hidden="true">
      <DomainArt domain={domain} run={inView} />
      <div className="backdrop__scrim" />
    </div>
  );
}
