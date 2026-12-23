import type { AttackResult } from '../model/result';
import { smeExamples } from './sme-examples';
import sme from './sme.json';
import { strongExamples } from './strong-examples';
import strong from './strong.json';
import { weakExamples } from './weak-examples';
import weak from './weak.json';

export interface Sample {
  id: 'weak' | 'sme' | 'strong';
  name: string;
  about: string;
  /** A made-up Graph export. */
  data: { value: { id: string }[] };
  /** Stand-ins for the attacks that have no rule yet. */
  examples: Record<string, AttackResult>;
}

/** Every tenant here is fictional. */
export const samples: Sample[] = [
  {
    id: 'weak',
    name: 'Weak',
    about: 'Started on MFA and never finished. Most policies are off or still being tested.',
    data: weak,
    examples: weakExamples,
  },
  {
    id: 'sme',
    name: 'Typical',
    about: 'A small business with the usual basics: MFA for everyone and legacy sign-ins blocked.',
    data: sme,
    examples: smeExamples,
  },
  {
    id: 'strong',
    name: 'Strong',
    about: 'Phishing-resistant MFA and managed devices for staff. One gap is easy to miss.',
    data: strong,
    examples: strongExamples,
  },
];
