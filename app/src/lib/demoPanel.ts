// PUBLIC DEMO KEYS. These four 24-word phrases are published on purpose: they
// are the panel (3) and employer (1) of the demo job, hold only testnet gas
// and no value, and exist so a visitor can click through the real reviewer
// flow. Anyone can act as a reviewer on the demo job. Never use them for a
// real hiring job. Real reviewers use their own keys (tools/reviewer-kit.mjs).
export const DEMO_JOB_ID = BigInt((import.meta as any).env?.VITE_DEMO_JOB_ID || '7');
export const DEMO_PANEL_MNEMONICS = [
  'reveal toast gain protect fancy slush peasant helmet spot trumpet scare race write silent include similar else cram intact kite moon globe boat multiply',
  'frown hurdle top frog gas social clip material speed wrist dog symptom marine dentist fish wolf capable forget thunder maze ugly extend song earth',
  'alarm quantum agent black mass radio another gas pride crew unique blanket forest illness solar quit gym must merge uncle erode sight hawk helmet',
] as const;
export const DEMO_EMPLOYER_MNEMONIC = 'random hub disorder congress crisp other bicycle trend chunk bleak unaware tobacco safe train cattle such siege thank clock control eyebrow observe erode nose';
