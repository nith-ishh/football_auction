import { PrismaClient } from '@prisma/client';
import { DEFAULT_USD_TO_INR_RATE, ExchangeRateInfo } from '@faa/shared';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export class CurrencyService {
  private memoryCache: ExchangeRateInfo | null = null;
  private lastFetchAt = 0;

  async getUsdToInrRate(prisma: PrismaClient): Promise<ExchangeRateInfo> {
    const now = Date.now();
    if (this.memoryCache && now - this.lastFetchAt < CACHE_TTL_MS) {
      return this.memoryCache;
    }

    // Try DB cache first
    const dbCached = await prisma.currencyRateCache.findUnique({
      where: { id: 'USD_INR' },
    });
    if (dbCached && now - dbCached.fetchedAt.getTime() < CACHE_TTL_MS) {
      this.memoryCache = {
        base: 'USD',
        quote: 'INR',
        rate: dbCached.rate,
        rateDate: dbCached.rateDate,
        source: dbCached.source,
        isFallback: false,
        lockedAtStart: false,
      };
      this.lastFetchAt = dbCached.fetchedAt.getTime();
      return this.memoryCache;
    }

    // Fetch live rate from Frankfurter v2 (with v1 fallback)
    try {
      const live = await this.fetchFromFrankfurter();
      await prisma.currencyRateCache.upsert({
        where: { id: 'USD_INR' },
        create: {
          id: 'USD_INR',
          base: 'USD',
          quote: 'INR',
          rate: live.rate,
          rateDate: live.rateDate,
          source: live.source,
          fetchedAt: new Date(),
        },
        update: {
          rate: live.rate,
          rateDate: live.rateDate,
          source: live.source,
          fetchedAt: new Date(),
        },
      });
      this.memoryCache = live;
      this.lastFetchAt = now;
      return live;
    } catch {
      if (dbCached) {
        return {
          base: 'USD',
          quote: 'INR',
          rate: dbCached.rate,
          rateDate: dbCached.rateDate,
          source: `${dbCached.source} (Cached)`,
          isFallback: true,
          lockedAtStart: false,
        };
      }
      return {
        base: 'USD',
        quote: 'INR',
        rate: DEFAULT_USD_TO_INR_RATE,
        rateDate: new Date().toISOString().slice(0, 10),
        source: 'Manual Fallback Rate (Frankfurter API unreachable)',
        isFallback: true,
        lockedAtStart: false,
      };
    }
  }

  async getEurToUsdRate(): Promise<{ rate: number; date: string; source: string; isFallback: boolean }> {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 4500);
      const res = await fetch('https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD', {
        signal: controller.signal,
      });
      clearTimeout(t);
      if (res.ok) {
        const data: any = await res.json();
        // Frankfurter v2 returns array [{ base, quote, rate, date }] or object { rates: { USD } }
        if (Array.isArray(data) && data[0]?.rate) {
          return {
            rate: Number(data[0].rate),
            date: String(data[0].date || new Date().toISOString().slice(0, 10)),
            source: 'Frankfurter API v2 (ECB)',
            isFallback: false,
          };
        }
        if (data?.rates?.USD) {
          return {
            rate: Number(data.rates.USD),
            date: String(data.date || new Date().toISOString().slice(0, 10)),
            source: 'Frankfurter API v2 (ECB)',
            isFallback: false,
          };
        }
      }
    } catch {
      // ignore and fall back
    }
    return {
      rate: 1.08,
      date: new Date().toISOString().slice(0, 10),
      source: 'Manual Fallback Rate',
      isFallback: true,
    };
  }

  private async fetchFromFrankfurter(): Promise<ExchangeRateInfo> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch('https://api.frankfurter.dev/v2/rates?base=USD&quotes=INR', {
        signal: controller.signal,
      });
      if (res.ok) {
        const data: any = await res.json();
        if (Array.isArray(data) && data[0]?.rate) {
          return {
            base: 'USD',
            quote: 'INR',
            rate: Number(Number(data[0].rate).toFixed(4)),
            rateDate: String(data[0].date || new Date().toISOString().slice(0, 10)),
            source: 'Frankfurter API v2 (frankfurter.dev)',
            isFallback: false,
            lockedAtStart: false,
          };
        }
        if (data?.rates?.INR) {
          return {
            base: 'USD',
            quote: 'INR',
            rate: Number(Number(data.rates.INR).toFixed(4)),
            rateDate: String(data.date || new Date().toISOString().slice(0, 10)),
            source: 'Frankfurter API v2 (frankfurter.dev)',
            isFallback: false,
            lockedAtStart: false,
          };
        }
      }

      // Fallback to v1 endpoint if v2 schema differs
      const v1Res = await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR', {
        signal: controller.signal,
      });
      if (v1Res.ok) {
        const v1: any = await v1Res.json();
        if (v1?.rates?.INR) {
          return {
            base: 'USD',
            quote: 'INR',
            rate: Number(Number(v1.rates.INR).toFixed(4)),
            rateDate: String(v1.date || new Date().toISOString().slice(0, 10)),
            source: 'Frankfurter API (frankfurter.dev)',
            isFallback: false,
            lockedAtStart: false,
          };
        }
      }
      throw new Error('Frankfurter API returned unexpected payload');
    } finally {
      clearTimeout(timer);
    }
  }
}

export const currencyService = new CurrencyService();
