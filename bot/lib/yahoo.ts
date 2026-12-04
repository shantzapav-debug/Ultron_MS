/** Thin Yahoo Finance chart + news helpers for Indian listings. */

export type QuotePoint = {
  date: string;
  close: number;
};

export type DailyBar = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type StockPerformance = {
  symbol: string;
  currency: string | null;
  exchangeName: string | null;
  shortName: string | null;
  regularMarketPrice: number | null;
  previousClose: number | null;
  range: string;
  interval: string;
  points: QuotePoint[];
  returnPct: number | null;
  maxDrawdownPct: number | null;
  high: number | null;
  low: number | null;
  asOf: string | null;
};

type ChartResponse = {
  chart?: {
    result?: Array<{
      meta?: {
        currency?: string;
        exchangeName?: string;
        shortName?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketTime?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{ close?: Array<number | null> }>;
      };
    }>;
    error?: { description?: string };
  };
};

function pct(from: number, to: number): number {
  return ((to - from) / from) * 100;
}

function maxDrawdownPct(closes: number[]): number | null {
  if (closes.length < 2) return null;
  let peak = closes[0]!;
  let worst = 0;
  for (const close of closes) {
    if (close > peak) peak = close;
    const dd = pct(peak, close);
    if (dd < worst) worst = dd;
  }
  return worst;
}

export async function fetchStockPerformance(options: {
  symbol: string;
  range?: string;
  interval?: string;
}): Promise<StockPerformance> {
  const range = options.range ?? "3mo";
  const interval = options.interval ?? "1d";
  const symbol = options.symbol.trim().toUpperCase();
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "moneyview-vi-analyst/0.1",
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Yahoo chart HTTP ${res.status} for ${symbol}`);
  }

  const body = (await res.json()) as ChartResponse;
  if (body.chart?.error?.description) {
    throw new Error(body.chart.error.description);
  }

  const result = body.chart?.result?.[0];
  if (!result) {
    throw new Error(`No chart data for ${symbol}`);
  }

  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const points: QuotePoint[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const close = closes[i];
    const ts = timestamps[i];
    if (close == null || ts == null || !Number.isFinite(close)) continue;
    points.push({
      date: new Date(ts * 1000).toISOString().slice(0, 10),
      close,
    });
  }

  const series = points.map((p) => p.close);
  const first = series[0];
  const last = series[series.length - 1];
  const meta = result.meta ?? {};

  return {
    symbol,
    currency: meta.currency ?? null,
    exchangeName: meta.exchangeName ?? null,
    shortName: meta.shortName ?? null,
    regularMarketPrice: meta.regularMarketPrice ?? last ?? null,
    previousClose: meta.previousClose ?? meta.chartPreviousClose ?? null,
    range,
    interval,
    points: points.slice(-12),
    returnPct:
      first != null && last != null && first !== 0 ? pct(first, last) : null,
    maxDrawdownPct: maxDrawdownPct(series),
    high: series.length ? Math.max(...series) : null,
    low: series.length ? Math.min(...series) : null,
    asOf: meta.regularMarketTime
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : points[points.length - 1]?.date ?? null,
  };
}

export type NewsItem = {
  title: string;
  publisher: string | null;
  link: string | null;
  publishedAt: string | null;
};

type NewsResponse = {
  news?: Array<{
    title?: string;
    publisher?: string;
    link?: string;
    providerPublishTime?: number;
  }>;
};

export async function fetchSymbolNews(
  symbol: string,
  limit = 8,
): Promise<NewsItem[]> {
  const url =
    `https://query1.finance.yahoo.com/v1/finance/search` +
    `?q=${encodeURIComponent(symbol)}&newsCount=${limit}&quotesCount=0`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "moneyview-vi-analyst/0.1",
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Yahoo search HTTP ${res.status} for ${symbol}`);
  }

  const body = (await res.json()) as NewsResponse;
  return (body.news ?? []).slice(0, limit).map((item) => ({
    title: item.title ?? "(untitled)",
    publisher: item.publisher ?? null,
    link: item.link ?? null,
    publishedAt: item.providerPublishTime
      ? new Date(item.providerPublishTime * 1000).toISOString()
      : null,
  }));
}

export async function fetchDailyBars(options: {
  symbol: string;
  range?: string;
}): Promise<DailyBar[]> {
  const range = options.range ?? "3mo";
  const symbol = options.symbol.trim().toUpperCase();
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?range=${encodeURIComponent(range)}&interval=1d`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "moneyview-vi-analyst/0.1",
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    throw new Error(`Yahoo chart HTTP ${res.status} for ${symbol}`);
  }

  const body = (await res.json()) as ChartResponse & {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: Array<number | null>;
            high?: Array<number | null>;
            low?: Array<number | null>;
            close?: Array<number | null>;
          }>;
        };
      }>;
    };
  };
  if (body.chart?.error?.description) {
    throw new Error(body.chart.error.description);
  }
  const result = body.chart?.result?.[0];
  if (!result) throw new Error(`No chart data for ${symbol}`);

  const timestamps = result.timestamp ?? [];
  const q = result.indicators?.quote?.[0] ?? {};
  const opens = q.open ?? [];
  const highs = q.high ?? [];
  const lows = q.low ?? [];
  const closes = q.close ?? [];
  const bars: DailyBar[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const open = opens[i];
    const high = highs[i];
    const low = lows[i];
    const close = closes[i];
    const ts = timestamps[i];
    if (
      ts == null ||
      open == null ||
      high == null ||
      low == null ||
      close == null ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close)
    ) {
      continue;
    }
    bars.push({
      date: new Date(ts * 1000).toISOString().slice(0, 10),
      open,
      high,
      low,
      close,
    });
  }
  return bars;
}

export async function fetchGoogleNewsRss(
  query: string,
  limit = 8,
): Promise<NewsItem[]> {
  const url =
    `https://news.google.com/rss/search?q=${encodeURIComponent(query)}` +
    `&hl=en-IN&gl=IN&ceid=IN:en`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "moneyview-vi-analyst/0.1",
      Accept: "application/rss+xml, application/xml, text/xml",
    },
  });

  if (!res.ok) {
    throw new Error(`Google News RSS HTTP ${res.status}`);
  }

  const xml = await res.text();
  const items: NewsItem[] = [];
  const blocks = xml.split("<item>").slice(1);
  for (const block of blocks) {
    if (items.length >= limit) break;
    const title = block.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/)?.[1]
      ?? block.match(/<title>(.*?)<\/title>/)?.[1]
      ?? null;
    const link = block.match(/<link>(.*?)<\/link>/)?.[1] ?? null;
    const pubDate = block.match(/<pubDate>(.*?)<\/pubDate>/)?.[1] ?? null;
    const source = block.match(/<source[^>]*>(.*?)<\/source>/)?.[1] ?? null;
    if (!title) continue;
    items.push({
      title: title.replace(/&amp;/g, "&").replace(/&#39;/g, "'"),
      publisher: source,
      link,
      publishedAt: pubDate ? new Date(pubDate).toISOString() : null,
    });
  }
  return items;
}
