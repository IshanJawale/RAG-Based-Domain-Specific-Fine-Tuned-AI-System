// Static content for the landing page. Titles in the wall are real provisions of Indian law; the numbers
// are the project's measured results (see the README and to_finetune/results).

export const STATUTES: string[] = [
  'Section 482, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Section 103, Bharatiya Nyaya Sanhita, 2023',
  'Article 21, Constitution of India, 1950',
  'Section 138, Negotiable Instruments Act, 1881',
  'Section 438, Code of Criminal Procedure, 1973',
  'Section 318, Bharatiya Nyaya Sanhita, 2023',
  'Section 80, Code of Civil Procedure, 1908',
  'Section 173, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Article 14, Constitution of India, 1950',
  'Section 73, Indian Contract Act, 1872',
  'Section 63, Bharatiya Sakshya Adhiniyam, 2023',
  'Section 480, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Section 498A, Indian Penal Code, 1860',
  'Article 226, Constitution of India, 1950',
  'Section 9, Arbitration and Conciliation Act, 1996',
  'Section 54, Transfer of Property Act, 1882',
  'Section 12, Protection of Women from Domestic Violence Act, 2005',
  'Section 66, Information Technology Act, 2000',
  'Section 7, Insolvency and Bankruptcy Code, 2016',
  'Section 6, Right to Information Act, 2005',
  'Section 13, Hindu Marriage Act, 1955',
  'Section 166, Motor Vehicles Act, 1988',
  'Section 156, Code of Criminal Procedure, 1973',
  'Section 316, Bharatiya Nyaya Sanhita, 2023',
  'Article 32, Constitution of India, 1950',
  'Section 34, Arbitration and Conciliation Act, 1996',
  'Section 5, Limitation Act, 1963',
  'Section 37, Narcotic Drugs and Psychotropic Substances Act, 1985',
  'Section 7, Prevention of Corruption Act, 1988',
  'Section 125, Code of Criminal Procedure, 1973',
  'Section 10, Specific Relief Act, 1963',
  'Section 2(47), Consumer Protection Act, 2019',
  'Section 106, Transfer of Property Act, 1882',
  'Section 4, Protection of Children from Sexual Offences Act, 2012',
  'Section 241, Companies Act, 2013',
  'Section 74, Indian Contract Act, 1872',
  'Section 482, Code of Criminal Procedure, 1973',
  'Section 528, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Article 19, Constitution of India, 1950',
  'Section 303, Bharatiya Nyaya Sanhita, 2023',
  'Section 151, Code of Civil Procedure, 1908',
  'Section 8, Hindu Succession Act, 1956',
  'Section 3, Scheduled Castes and Scheduled Tribes (Prevention of Atrocities) Act, 1989',
  'Section 144, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Section 65B, Indian Evidence Act, 1872',
  'Section 11, Arbitration and Conciliation Act, 1996',
  'Section 100, Code of Civil Procedure, 1908',
  'Section 29A, Insolvency and Bankruptcy Code, 2016',
  'Section 420, Indian Penal Code, 1860',
  'Section 85, Bharatiya Nyaya Sanhita, 2023',
  'Article 22, Constitution of India, 1950',
  'Section 142, Negotiable Instruments Act, 1881',
  'Section 41, Specific Relief Act, 1963',
  'Section 17, Registration Act, 1908',
  'Section 20, Specific Relief Act, 1963',
  'Section 35, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Section 24, Hindu Marriage Act, 1955',
  'Section 16, Central Goods and Services Tax Act, 2017',
  'Section 143(3), Income-tax Act, 1961',
  'Section 139, Negotiable Instruments Act, 1881',
  'Section 17A, Prevention of Corruption Act, 1988',
  'Section 12, Right to Education Act, 2009',
  'Section 14, Limitation Act, 1963',
  'Section 105, Bharatiya Nyaya Sanhita, 2023',
  'Section 19, Right to Information Act, 2005',
  'Section 23, Indian Contract Act, 1872',
  'Section 164, Code of Criminal Procedure, 1973',
  'Article 300A, Constitution of India, 1950',
  'Section 354, Indian Penal Code, 1860',
  'Section 2(1)(d), Consumer Protection Act, 2019',
  'Section 111, Bharatiya Nyaya Sanhita, 2023',
  'Section 15, Juvenile Justice (Care and Protection of Children) Act, 2015',
  'Section 14, Insolvency and Bankruptcy Code, 2016',
  'Section 311, Code of Criminal Procedure, 1973',
  'Section 17, Hindu Succession Act, 1956',
  'Section 4, Dowry Prohibition Act, 1961',
  'Section 62, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Section 79, Information Technology Act, 2000',
  'Section 36, Arbitration and Conciliation Act, 1996',
  'Section 143A, Negotiable Instruments Act, 1881',
  'Section 5, Hindu Marriage Act, 1955',
  'Section 22, Indian Contract Act, 1872',
  'Order VII Rule 11, Code of Civil Procedure, 1908',
  'Section 34, Indian Penal Code, 1860',
  'Section 25F, Industrial Disputes Act, 1947',
  'Section 4, Payment of Gratuity Act, 1972',
  'Article 25, Constitution of India, 1950',
  'Section 67, Information Technology Act, 2000',
  'Section 9, Code of Civil Procedure, 1908',
  'Section 378, Indian Penal Code, 1860',
  'Section 3, Limitation Act, 1963',
  'Section 436, Code of Criminal Procedure, 1973',
  'Section 108, Transfer of Property Act, 1882',
  'Section 154, Code of Criminal Procedure, 1973',
  'Section 19, Protection of Women from Domestic Violence Act, 2005',
  'Section 132, Central Goods and Services Tax Act, 2017',
  'Section 63, Bharatiya Nyaya Sanhita, 2023',
  'Section 190, Code of Criminal Procedure, 1973',
  'Section 28, Indian Contract Act, 1872',
  'Section 3, Arms Act, 1959',
  'Section 5, Special Marriage Act, 1954',
  'Section 2(7), Consumer Protection Act, 2019',
  'Section 115, Code of Civil Procedure, 1908',
  'Section 175, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Section 35, Indian Stamp Act, 1899',
  'Section 302, Indian Penal Code, 1860',
  'Section 12A, Insolvency and Bankruptcy Code, 2016',
  'Section 447, Companies Act, 2013',
  'Article 51A, Constitution of India, 1950',
  'Section 173, Code of Criminal Procedure, 1973',
  'Section 376, Indian Penal Code, 1860',
  'Section 187, Bharatiya Nagarik Suraksha Sanhita, 2023',
  'Section 439, Code of Criminal Procedure, 1973',
  'Section 106, Bharatiya Nyaya Sanhita, 2023',
  'Section 129, Indian Contract Act, 1872',
  'Section 18, Specific Relief Act, 1963',
  'Section 33, Industrial Disputes Act, 1947',
  'Section 90, Indian Succession Act, 1925',
  'Section 20, Protection of Women from Domestic Violence Act, 2005',
  'Section 8, Right to Information Act, 2005',
  'Section 91, Code of Civil Procedure, 1908',
  'Section 36, Specific Relief Act, 1963',
  'Section 66C, Information Technology Act, 2000',
  'Section 66D, Information Technology Act, 2000',
  'Section 108, Indian Evidence Act, 1872',
  'Section 113B, Indian Evidence Act, 1872',
  'Section 27, Indian Evidence Act, 1872',
  'Section 10, Indian Contract Act, 1872',
  'Section 197, Code of Criminal Procedure, 1973',
  'Section 320, Code of Criminal Procedure, 1973',
  'Section 357, Code of Criminal Procedure, 1973',
  'Section 36A, Narcotic Drugs and Psychotropic Substances Act, 1985',
  'Section 9, Prevention of Corruption Act, 1988',
  'Section 4, Maintenance and Welfare of Parents and Senior Citizens Act, 2007',
  'Section 23, Maintenance and Welfare of Parents and Senior Citizens Act, 2007',
  'Section 43D, Unlawful Activities (Prevention) Act, 1967',
  'Section 2(s), Industrial Disputes Act, 1947',
  'Section 188, Companies Act, 2013',
  'Section 143, Companies Act, 2013',
  'Section 14, Securities and Exchange Board of India Act, 1992',
  'Section 15, Sale of Goods Act, 1930',
  'Section 16, Sale of Goods Act, 1930',
  'Section 4, Special Marriage Act, 1954',
  'Section 27, Special Marriage Act, 1954',
  'Section 13B, Hindu Marriage Act, 1955',
  'Section 25, Hindu Marriage Act, 1955',
  'Section 6, Hindu Succession Act, 1956',
  'Section 14, Hindu Succession Act, 1956',
  'Section 7, Guardians and Wards Act, 1890',
  'Section 3, Dowry Prohibition Act, 1961',
  'Section 18, Scheduled Castes and Scheduled Tribes (Prevention of Atrocities) Act, 1989',
  'Section 163A, Motor Vehicles Act, 1988',
  'Section 185, Motor Vehicles Act, 1988',
  'Section 134, Motor Vehicles Act, 1988',
  'Section 148, Negotiable Instruments Act, 1881',
  'Section 141, Negotiable Instruments Act, 1881',
];

export const MODEL_CHIPS = [
  { name: 'Qwen3-VL 4B Legal', note: 'On this laptop' },
  { name: 'Qwen3-VL 8B Legal', note: 'On this laptop' },
  { name: 'HPC cluster', note: 'Over an SSH tunnel' },
  { name: 'Gemini', note: 'Cloud, optional' },
];

export const DEMO = {
  question: 'Can I get anticipatory bail before I am arrested?',
  steps: [
    'Analysing query intent',
    'Searching Acts, Supreme Court and High Court corpora',
    'Reranking 20 candidates',
  ],
  answer:
    'Yes. Section 482 of the Bharatiya Nagarik Suraksha Sanhita, 2023 lets you apply to the Court of Session or the High Court for a direction that you be released on bail if you are arrested [1]. It replaces Section 438 of the Code of Criminal Procedure, 1973 [2]. The Supreme Court has held that this protection need not be time-limited [3].',
  sources: [
    {
      badge: 'ACT',
      title: 'The Bharatiya Nagarik Suraksha Sanhita, 2023',
      line: 'Section 482',
      rel: 0.96,
    },
    { badge: 'ACT', title: 'The Code of Criminal Procedure, 1973', line: 'Section 438', rel: 0.95 },
    {
      badge: 'SC',
      title: 'Sushila Aggarwal v. State (NCT of Delhi)',
      line: 'Supreme Court of India',
      rel: 0.92,
    },
  ],
};

export type DomainId = 'legal' | 'medicine' | 'engineering' | 'finance';

export interface DomainInfo {
  id: DomainId;
  /** "01" .. "04" */
  num: string;
  name: string;
  /** the word the hero headline cycles through */
  word: string;
  status: 'live' | 'soon';
  blurb: string;
  does: string[];
  sources: string;
}

/** The four domains, in the same shape: Legal is live, the others are the roadmap. */
export const DOMAINS: DomainInfo[] = [
  {
    id: 'legal',
    num: '01',
    name: 'Legal',
    word: 'Law',
    status: 'live',
    blurb:
      'Ask in plain words. SEVA searches the Acts and judgments, reranks what it finds, and writes the answer with the sources beside it. Ask for a notice, a bail application or a plaint and it hands you a Word file with every missing detail marked.',
    does: ['Bare acts', 'Case law', 'Document drafting'],
    sources: 'Central Acts, Supreme Court and High Court judgments',
  },
  {
    id: 'medicine',
    num: '02',
    name: 'Medicine',
    word: 'Medicine',
    status: 'soon',
    blurb:
      'Clinical guidelines, drug references and literature search, answered with the passage each statement came from, on a machine that never sends a patient detail anywhere.',
    does: ['Guidelines', 'Drug references', 'Literature search'],
    sources: 'Treatment guidelines, national formularies, open-access journals',
  },
  {
    id: 'engineering',
    num: '03',
    name: 'Engineering',
    word: 'Engineering',
    status: 'soon',
    blurb:
      'Standards and design codes looked up by clause, with deterministic calculators doing the arithmetic so the numbers are never guessed by the model.',
    does: ['Code clauses', 'Design checks', 'Calculators'],
    sources: 'BIS standards, IRC and NBC publications, manufacturer datasheets',
  },
  {
    id: 'finance',
    num: '04',
    name: 'Finance',
    word: 'Finance',
    status: 'soon',
    blurb:
      'Regulations, circulars and filings researched across regulators, with every figure in an answer traced back to the document that states it.',
    does: ['Regulation', 'Compliance', 'Filings'],
    sources: 'RBI and SEBI circulars, company filings, tax and GST notifications',
  },
];

export const DOMAIN_BY_ID = Object.fromEntries(DOMAINS.map((d) => [d.id, d])) as Record<
  DomainId,
  DomainInfo
>;

const MEDICINE_TERMS = [
  'ICD-10 E11, Type 2 diabetes mellitus',
  'ICD-10 I21, Acute myocardial infarction',
  'ICD-10 J18, Pneumonia, organism unspecified',
  'Metformin 500 mg, twice daily with meals',
  'Atorvastatin 20 mg at night',
  'WHO Model List of Essential Medicines',
  'National List of Essential Medicines, 2022',
  'Surviving Sepsis Campaign, hour-1 bundle',
  'Standard Treatment Workflows, ICMR',
  'Warfarin and INR monitoring',
  'Drugs and Cosmetics Act, 1940',
  'Clinical Establishments Act, 2010',
  'HbA1c below 7 percent in most adults',
  'Glasgow Coma Scale, 3 to 15',
  'Apgar score at one and five minutes',
  'Paracetamol: no more than 4 g in 24 hours',
  'ACE inhibitors and hyperkalaemia',
  'Beta-lactam allergy and cross-reactivity',
  'National TB Elimination Programme',
  'Dengue: warning signs and fluid management',
  'Anaemia in pregnancy: iron and folic acid',
  'Malaria: artemisinin combination therapy',
  'Chest pain: ECG within 10 minutes',
  'Insulin: onset, peak and duration',
  'Pharmacovigilance Programme of India',
  'Mental Healthcare Act, 2017',
];

const ENGINEERING_TERMS = [
  'IS 456:2000, Plain and Reinforced Concrete',
  'IS 800:2007, General Construction in Steel',
  'IS 1893 (Part 1):2016, Earthquake Resistant Design',
  'IS 875 (Part 3), Wind Loads on Buildings',
  'IRC:6, Loads and Load Combinations for Bridges',
  'National Building Code of India, 2016',
  'IS 1786, High Strength Deformed Steel Bars',
  'IS 10262:2019, Concrete Mix Proportioning',
  'IS 2062, Hot Rolled Steel for General Structures',
  'IS 13920, Ductile Detailing of Reinforced Concrete',
  'IS 3370, Concrete Structures for Liquids',
  'ASME B31.3, Process Piping',
  'ISO 9001:2015, Quality Management Systems',
  'IEC 60364, Low-voltage Electrical Installations',
  'IS 732, Electrical Wiring Installations',
  'Beam deflection: span over 250',
  'Euler buckling load of a pin-ended column',
  'Reynolds number and pipe friction',
  'IS 4326, Earthquake Resistant Buildings',
  'IS 6403, Bearing Capacity of Shallow Foundations',
  'IS 2911, Design of Pile Foundations',
  'Factories Act, 1948: safety provisions',
  'Energy Conservation Building Code, 2017',
  'Factor of safety against overturning',
];

const FINANCE_TERMS = [
  'SEBI (LODR) Regulations, 2015',
  'SEBI (Prohibition of Insider Trading) Regulations, 2015',
  'RBI Master Direction on KYC',
  'Ind AS 115, Revenue from Contracts with Customers',
  'Ind AS 116, Leases',
  'Prevention of Money Laundering Act, 2002',
  'Foreign Exchange Management Act, 1999',
  'Basel III Capital Regulations, RBI',
  'Section 134, Companies Act, 2013',
  'Banking Regulation Act, 1949',
  'Section 80C, Income-tax Act, 1961',
  'Section 194A, Income-tax Act, 1961',
  'GST: conditions for input tax credit',
  'Insolvency and Bankruptcy Code, 2016',
  'SEBI (Mutual Funds) Regulations, 1996',
  'Securities Contracts (Regulation) Act, 1956',
  'RBI Fair Practices Code for Lenders',
  'Payment and Settlement Systems Act, 2007',
  'Reserve Bank of India Act, 1934',
  'SARFAESI Act, 2002',
  'Net present value and internal rate of return',
  'Debt service coverage ratio',
  'Weighted average cost of capital',
  'Ind AS 109, Financial Instruments',
  'Digital Personal Data Protection Act, 2023',
];

export interface WallItem {
  text: string;
  d: DomainId;
}

/** The hero's wall of text: real provision and standard titles from all four domains, interleaved. */
export const WALL: WallItem[] = (() => {
  const others: WallItem[][] = [
    MEDICINE_TERMS.map((text) => ({ text, d: 'medicine' as const })),
    ENGINEERING_TERMS.map((text) => ({ text, d: 'engineering' as const })),
    FINANCE_TERMS.map((text) => ({ text, d: 'finance' as const })),
  ];
  const legal = STATUTES.slice(0, 78).map((text) => ({ text, d: 'legal' as const }));
  const out: WallItem[] = [];
  const max = Math.max(legal.length, ...others.map((o) => o.length));
  for (let i = 0; i < max; i++) {
    for (const o of others) if (o[i]) out.push(o[i] as WallItem);
    for (const l of [legal[i * 3], legal[i * 3 + 1], legal[i * 3 + 2]]) if (l) out.push(l);
  }
  return out;
})();

export interface Benchmark {
  id: string;
  name: string;
  rouge: number;
  f1: number | null;
  highlight?: boolean;
}

/** 521 clean test questions: ROUGE-L and citation F1 */
export const BENCHMARKS: Benchmark[] = [
  { id: 'base4', name: 'Base Qwen3-VL 4B', rouge: 21.7, f1: 55.8 },
  { id: 'base8', name: 'Base Qwen3-VL 8B', rouge: 21.4, f1: null },
  { id: 'old', name: 'Best earlier adapter', rouge: 28.0, f1: null },
  { id: 'v24', name: 'SEVA v2, 4B', rouge: 58.4, f1: 81.1, highlight: true },
  { id: 'v28', name: 'SEVA v2, 8B', rouge: 58.5, f1: 81.4, highlight: true },
];

export const PIPELINE_COUNT = [
  { at: 0, value: 5_680_000 },
  { at: 0.22, value: 5_680_000 },
  { at: 0.44, value: 50 },
  { at: 0.66, value: 5 },
  { at: 1, value: 5 },
];

export const REPO_URL =
  'https://github.com/IshanJawale/RAG-Based-Domain-Specific-Fine-Tuned-AI-System';
