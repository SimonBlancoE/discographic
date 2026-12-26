import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CURRENCY, convertReleasePrices, convertAmountWithRates, normalizeCurrency } from '../server/services/exchangeRates.js';

const getRate = vi.hoisted(() => vi.fn(async (currency: string) => ({
  rates: new Map([['2026-10-01', currency === 'USD' ? 1.1 : 0.85]]),
})));
vi.mock('ecb-exchange-rates-ts', () => ({ EcbClient: class { getRate = getRate; } }));

const rates = { EUR: 1, USD: 1.1, GBP: 0.85 };

describe('exchange rate helpers', () => {
  it('normalizes unsupported currencies back to EUR', () => {
    expect(normalizeCurrency('usd')).toBe('USD');
    expect(normalizeCurrency('cad')).toBe(DEFAULT_CURRENCY);
    expect(normalizeCurrency(null)).toBe(DEFAULT_CURRENCY);
  });

  it('converts EUR into USD', () => {
    expect(convertAmountWithRates(10, 'EUR', 'USD', rates)).toBeCloseTo(11);
  });

  it('converts USD into EUR', () => {
    expect(convertAmountWithRates(11, 'USD', 'EUR', rates)).toBeCloseTo(10);
  });

  it('converts GBP into USD via EUR cross-rate', () => {
    expect(convertAmountWithRates(8.5, 'GBP', 'USD', rates)).toBeCloseTo(11);
  });

  it('returns null for empty amounts', () => {
    expect(convertAmountWithRates(null, 'EUR', 'USD', rates)).toBeNull();
  });

  it('returns null for undefined amounts', () => {
    expect(convertAmountWithRates(undefined, 'EUR', 'USD', rates)).toBeNull();
  });

  it('returns null for empty string amounts', () => {
    expect(convertAmountWithRates('', 'EUR', 'USD', rates)).toBeNull();
  });

  it('returns null for non-finite amounts', () => {
    expect(convertAmountWithRates('abc', 'EUR', 'USD', rates)).toBeNull();
    expect(convertAmountWithRates(NaN, 'EUR', 'USD', rates)).toBeNull();
    expect(convertAmountWithRates(Infinity, 'EUR', 'USD', rates)).toBeNull();
  });

  it('returns same value when source equals target', () => {
    expect(convertAmountWithRates(42, 'USD', 'USD', rates)).toBe(42);
    expect(convertAmountWithRates(10, 'EUR', 'EUR', rates)).toBe(10);
  });

  it('throws when a required rate is missing', () => {
    expect(() => convertAmountWithRates(10, 'EUR', 'JPY', rates)).toThrow('Missing exchange rate');
    expect(() => convertAmountWithRates(10, 'JPY', 'EUR', rates)).toThrow('Missing exchange rate');
  });

  it('rounds to two decimal places', () => {
    // 10 GBP -> EUR: 10 / 0.85 = 11.764705...
    const result = convertAmountWithRates(10, 'GBP', 'EUR', rates);
    expect(result).toBe(11.76);
  });
});

describe('convertReleasePrices', () => {
  it('does not contact the ECB when displaying EUR prices in EUR', async () => {
    await convertReleasePrices({ estimated_value: 10, listing_price_eur: 20 }, 'EUR');
    expect(getRate).not.toHaveBeenCalled();
  });

  it('converts estimated_value and listing_price to target currency', async () => {
    const release = { estimated_value: 10, listing_price_eur: 20, title: 'Test' };
    const result = await convertReleasePrices(release, 'USD');
    expect(result.estimated_value).toBeCloseTo(11);
    expect(result.listing_price).toBeCloseTo(22);
    expect(result.display_currency).toBe('USD');
    expect(result.title).toBe('Test');
  });

  it('returns null listing_price when listing_price_eur is null', async () => {
    const release = { estimated_value: 10, listing_price_eur: null };
    const result = await convertReleasePrices(release, 'USD');
    expect(result.estimated_value).toBeCloseTo(11);
    expect(result.listing_price).toBeNull();
  });

  it('returns null estimated_value when it is null', async () => {
    const release = { estimated_value: null, listing_price_eur: 5 };
    const result = await convertReleasePrices(release, 'GBP');
    expect(result.estimated_value).toBeNull();
    expect(result.listing_price).toBeCloseTo(4.25);
  });

  it('preserves values when target is EUR', async () => {
    const release = { estimated_value: 10, listing_price_eur: 20 };
    const result = await convertReleasePrices(release, 'EUR');
    expect(result.estimated_value).toBe(10);
    expect(result.listing_price).toBe(20);
  });
});

describe('getExchangeSnapshot', () => {
  it('successfully returns rates when queried', async () => {
    const { getExchangeSnapshot } = await import('../server/services/exchangeRates.js');
    const snapshot = await getExchangeSnapshot(['USD', 'GBP']);
    expect(snapshot.rates).toBeDefined();
    expect(snapshot.rates.EUR).toBe(1);
    expect(typeof snapshot.rates.USD).toBe('number');
    expect(snapshot.rates.USD).toBeGreaterThan(0);
    expect(typeof snapshot.rates.GBP).toBe('number');
    expect(snapshot.rates.GBP).toBeGreaterThan(0);
  });
});

