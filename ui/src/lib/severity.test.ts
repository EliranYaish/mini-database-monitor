import { describe, expect, it } from 'vitest';
import { classify } from './severity';

describe('classify (by mean latency in ms)', () => {
  it('is ok below 100 ms', () => {
    expect(classify({ mean_ms: 0.4 })).toBe('ok');
    expect(classify({ mean_ms: 99.9 })).toBe('ok');
  });

  it('is unusual from 100 ms up to 400 ms', () => {
    expect(classify({ mean_ms: 100 })).toBe('notice');
    expect(classify({ mean_ms: 399.9 })).toBe('notice');
  });

  it('is a warning from 400 ms up to 1000 ms', () => {
    expect(classify({ mean_ms: 400 })).toBe('warning');
    expect(classify({ mean_ms: 999.9 })).toBe('warning');
  });

  it('is critical from 1000 ms', () => {
    expect(classify({ mean_ms: 1000 })).toBe('critical');
    expect(classify({ mean_ms: 5170 })).toBe('critical');
  });
});
