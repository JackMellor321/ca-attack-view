import smeLater from './sme-later.json';
import sme from './sme.json';
import strong from './strong.json';
import weak from './weak.json';

export interface Sample {
  id: 'weak' | 'sme' | 'strong';
  name: string;
  about: string;
  /** A made-up Graph export. */
  data: { value: { id: string }[] };
}

/** Every tenant here is fictional. */
export const samples: Sample[] = [
  {
    id: 'weak',
    name: 'Weak',
    about: 'Started on MFA and never finished. Most policies are off or still being tested.',
    data: weak,
  },
  {
    id: 'sme',
    name: 'Typical',
    about: 'A small business with the usual basics: MFA for everyone and legacy sign-ins blocked.',
    data: sme,
  },
  {
    id: 'strong',
    name: 'Strong',
    about: 'Phishing-resistant MFA and managed devices for staff. None of it covers apps that sign in as themselves.',
    data: strong,
  },
];

/** The typical tenant, and the same tenant three months later. Also fictional. */
export const sampleComparison = {
  older: { name: 'Typical sample tenant in March', data: sme },
  newer: { name: 'Typical sample tenant in June', data: smeLater },
};

/** What a sample is called in the page's address, so a link can open it. */
export type SampleLink = Sample['id'] | 'comparison';

const links: [SampleLink, string][] = [['weak', 'weak'], ['sme', 'typical'], ['strong', 'strong'], ['comparison', 'comparison']];

export function sampleAddress(link: SampleLink): string {
  return `?sample=${links.find(([id]) => id === link)![1]}`;
}

/** Null for any address that doesn't name a sample. */
export function sampleFromAddress(search: string): SampleLink | null {
  const wanted = new URLSearchParams(search).get('sample');
  return links.find(([, name]) => name === wanted)?.[0] ?? null;
}
