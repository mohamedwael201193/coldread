// Leak check for the candidate's Part 1 (skills) text (plan §8.4).
// Pure, runs on every keystroke (debounced by the caller). It is a helper,
// not a guarantee: the chain cannot inspect ciphertext, and writing style
// can still identify a person. Prefer short structured answers.
//
// Severity: `block` disables Submit; `warn` needs an explicit acknowledgement.
export type LeakSeverity = 'block' | 'warn';
export interface LeakFinding {
  severity: LeakSeverity;
  kind: string;
  message: string;
  match: string;
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?:\+?\d[\d\s().-]{7,}\d)/g;
const URL = /\b(?:https?:\/\/|www\.)[^\s)]+/gi;
const HANDLE = /(?:^|[\s(])(?:@[\w.]{2,}|(?:linkedin\.com|github\.com|x\.com|twitter\.com|instagram\.com|behance\.net|vimeo\.com|youtube\.com)\/\S+)/gi;
const NAME_INTRO = /\b(?:i am|i'm|my name is|this is|regards,?|best,?|sincerely,?)\s+([A-ZÀ-Ý][a-zà-ÿ]+(?:\s+[A-ZÀ-Ý][a-zà-ÿ]+){0,2})/gi;
const AGE_HINT = /\b(?:i'?m|i am|aged?)\s+(\d{2})\b|\bborn in (19|20)\d{2}\b|\bclass of (19|20)\d{2}\b|\bgraduat\w*\s+(?:in\s+)?(19|20)\d{2}\b/gi;
const GENDERED = /\b(?:as a (?:woman|man|female|male)|i am (?:a )?(?:woman|man|female|male|mother|father|wife|husband))\b/gi;
const DATA_URI = /data:[a-z]+\/[a-z0-9.+-]+;base64,/gi;
const EXIF = /\bexif\b/gi;

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface LeakCheckOptions {
  /** Name tokens from Part 2 (the applicant's own name), folded and matched case-insensitively. */
  ownNameTokens?: string[];
  /** Small configurable list of city / university names to flag. */
  placeNames?: string[];
}

/** Check one text. Returns findings in first-appearance order, de-duplicated by kind+match. */
export function leakCheck(text: string, opts: LeakCheckOptions = {}): LeakFinding[] {
  const out: LeakFinding[] = [];
  const seen = new Set<string>();
  const push = (f: LeakFinding) => {
    const k = `${f.kind}:${f.match.toLowerCase()}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(f);
  };
  const scan = (re: RegExp, severity: LeakSeverity, kind: string, message: string) => {
    for (const m of text.matchAll(re)) {
      push({ severity, kind, message, match: m[0].slice(0, 80) });
    }
  };
  scan(EMAIL, 'block', 'email', 'An email address identifies you. Remove it.');
  scan(PHONE, 'block', 'phone', 'A phone number identifies you. Remove it.');
  scan(URL, 'block', 'url', 'A link can identify you (profile, portfolio, social). Remove it.');
  scan(HANDLE, 'block', 'handle', 'A handle or profile link identifies you. Remove it.');
  scan(DATA_URI, 'block', 'data-uri', 'Embedded file data can carry identity (EXIF, metadata). Remove it.');
  scan(EXIF, 'warn', 'exif', 'Mentioning EXIF suggests attached files may carry metadata. Check any upload.');
  scan(NAME_INTRO, 'block', 'name-intro', 'This reads as a name introduction. Remove the name.');
  scan(AGE_HINT, 'warn', 'age', 'An age or graduation year narrows who you are. Remove it unless the job asks.');
  scan(GENDERED, 'warn', 'gendered', 'Gendered self-reference can identify you. Consider removing it.');

  const folded = fold(text);
  for (const token of opts.ownNameTokens ?? []) {
    const t = fold(token.trim());
    if (t.length < 3) continue;
    if (new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(folded)) {
      push({ severity: 'block', kind: 'own-name', message: 'Your own name (from Part 2) appears in your work answers. Remove it.', match: token });
    }
  }
  for (const place of opts.placeNames ?? []) {
    const p = fold(place.trim());
    if (p.length < 3) continue;
    if (new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(folded)) {
      push({ severity: 'warn', kind: 'place', message: `A place name ("${place}") can narrow who you are. Consider removing it.`, match: place });
    }
  }
  return out;
}

export const leakBlocksSubmit = (findings: LeakFinding[]) => findings.some((f) => f.severity === 'block');
export const leakNeedsAck = (findings: LeakFinding[]) => findings.some((f) => f.severity === 'warn');
