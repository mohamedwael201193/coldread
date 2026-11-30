import { describe, expect, it } from 'vitest';
import { pqMessage, digestApply } from '../src/lib/digests';

describe('pqMessage matches PqcLib.pqMessage on chain', () => {
  const digest = '0xE45E5B04CEE8C65014E4BD2949F4C9A36FDFAAEF647F537D2478871C1C878123' as const;
  it('is exactly qorechain-msg-v1|qorechain-diana|0x + 64 lowercase hex, 99 bytes', () => {
    const msg = new TextDecoder().decode(pqMessage(digest));
    expect(msg).toBe('qorechain-msg-v1|qorechain-diana|0xe45e5b04cee8c65014e4bd2949f4c9a36fdfaaef647f537d2478871c1c878123');
    expect(pqMessage(digest).length).toBe(99);
  });
  it('digestApply is the value the live contract returned for the same inputs', () => {
    const d = digestApply({
      contract: '0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133',
      jobId: 2n,
      applicant: '0xbc0A5d8Ce4CDf61B713b600724374744ABbFC24a',
      skillsHash: '0xf54a21b7d5e15e94aba8ca1dcb8e50eb6ede7e22e89226ea37324e0db53a75f0',
      identityHash: '0x4c0ea59010a278ef54b8e9f12e485eff81b8a587055c9578e7bd6ef78cf19869',
      kCommit: '0x7fb017dbb3476497acd472959506414f1e92c8fbc4e73dabdc64fb063b8b77d5',
      sigDeadline: 1796001613n,
    });
    // Value returned by Coldread.digestApply on Diana (eth_call) for these exact inputs.
    expect(d).toBe('0xe45e5b04cee8c65014e4bd2949f4c9a36fdfaaef647f537d2478871c1c878123');
  });
});
