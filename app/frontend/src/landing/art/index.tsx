import { EngineeringArt } from './EngineeringArt';
import { FinanceArt } from './FinanceArt';
import { HardwareArt } from './HardwareArt';
import { LegalArt } from './LegalArt';
import { MedicineArt } from './MedicineArt';
import type { ArtKey, DomainKey } from './common';

export type { ArtKey, DomainKey };

/** The full-bleed, animated, hand-drawn backdrop of one domain. */
export function DomainArt({ domain, run }: { domain: ArtKey; run: boolean }) {
  switch (domain) {
    case 'legal':
      return <LegalArt run={run} />;
    case 'medicine':
      return <MedicineArt run={run} />;
    case 'engineering':
      return <EngineeringArt run={run} />;
    case 'finance':
      return <FinanceArt run={run} />;
    case 'hardware':
      return <HardwareArt run={run} />;
  }
}
