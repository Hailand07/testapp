import { describe, expect, it } from 'vitest';
import { aigu, entendu } from '../src/style/son';

describe('ce que l’on entend', () => {
  it('deux fois plus loin, deux fois moins fort', () => { expect(entendu(1e5, 200) / entendu(1e5, 400)).toBeCloseTo(2, 9); });
  it('sans air, le silence', () => { expect(entendu(4e6, 5, 0)).toBe(0); expect(entendu(4e6, 100, 0.01)).toBeLessThan(0.2 * entendu(4e6, 100)); });
  it('plus d’énergie s’entend mieux, sans jamais dépasser le plein', () => { let v = 0; for (const e of [1e3, 1e4, 1e5, 1e6]) { const n = entendu(e, 60); expect(n).toBeGreaterThan(v); v = n; } expect(entendu(1e12, 0)).toBe(1); });
  it('de loin, il ne reste que le grave', () => { expect(aigu(0)).toBeGreaterThan(8000); expect(aigu(600)).toBeLessThan(1000); });
});
