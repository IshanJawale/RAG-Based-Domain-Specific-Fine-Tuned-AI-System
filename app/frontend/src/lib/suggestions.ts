export interface Suggestion {
  title: string;
  question: string;
}

export const ASK_SUGGESTIONS: Suggestion[] = [
  {
    title: 'Anticipatory bail',
    question:
      'What is the procedure for anticipatory bail under Section 438 CrPC and its BNSS equivalent?',
  },
  {
    title: 'Article 21',
    question:
      'Explain Article 21 of the Indian Constitution and the landmark cases that expanded it.',
  },
  {
    title: 'Cheque bounce',
    question:
      'What are the remedies and limitation period for a cheque dishonour under Section 138 of the NI Act?',
  },
];

export const DRAFT_SUGGESTIONS: Suggestion[] = [
  {
    title: 'Legal notice',
    question:
      'Draft a legal notice for breach of contract for an unpaid invoice of INR 15,00,000 under Section 73 of the Indian Contract Act.',
  },
  {
    title: 'Bail application',
    question:
      'Draft a regular bail application for an accused arrested in an FIR for cheating under Section 318 BNS, in custody for 45 days, with the charge-sheet already filed.',
  },
  {
    title: 'Notice to Government',
    question:
      'Draft a notice to the state government under Section 80 CPC before filing a suit for unpaid land compensation.',
  },
];
