// Momentum-adjusted, category-relative implied-value model.
//
// The naive radar ranks by TVL times a multiple, which crowns shrinking
// giants: most top watchlist rows were losing TVL in the snapshot week.
// This model makes two corrections and shows both on every row:
//   1. Momentum adjustment: the 7-day TVL change scales implied value,
//      clamped so one wild week cannot dominate (factor 0.55x to 1.45x).
//   2. Category-relative ranking: every row carries its rank and
//      percentile inside its own category, because the watchlist is
//      curator-heavy and raw TVL buries every non-curator.
// Implied value is stated as a band (low/base/high), never one
// false-precision number. Wording: a protocol "records no token" on
// DefiLlama; the record is not proof that none exists.

export interface Protocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

const EXCLUDED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking',
  'Restaked BTC', 'CEX',
]);

const CATEGORY_MULTIPLE: Record<string, number> = {
  'Risk Curators': 0.35, 'RWA': 0.5, 'Lending': 0.45, 'Dexs': 0.6,
  'Yield': 0.4, 'Onchain Capital Allocator': 0.35, 'Derivatives': 0.7,
  'Prediction Market': 0.8, 'Payments': 0.55, 'Insurance': 0.4,
};

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text);
  return {
    as_of: raw.as_of, source: raw.source, floor_usd: raw.floor_usd,
    protocols: raw.protocols, watchlist: raw.watchlist,
  };
}

function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

function isWrappedProduct(p: Protocol): boolean {
  if (EXCLUDED_CATEGORIES.has(p.category)) return true;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return true;
  if (/\s(v2|v3|2\.0|3\.0)$/i.test(p.name)) return true;
  return /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/.test(p.name);
}

/**
 * 7-day momentum as a bounded multiplier: -30% -> 0.55x, +30% -> 1.45x.
 * The clamp is the point: momentum should reorder close rivals and demote
 * shrinking giants, never let one noisy week crown a tiny protocol.
 */
export function momentumFactor(change7d: number | null): number {
  if (change7d === null || !Number.isFinite(change7d)) return 1;
  const clamped = Math.max(-30, Math.min(30, change7d));
  return 1 + clamped * 0.015;
}

function maturityFactor(listedAt: string | null, asOf: string): number {
  if (!listedAt) return 0.9;
  const days = (Date.parse(asOf) - Date.parse(listedAt)) / 86_400_000;
  if (!Number.isFinite(days) || days < 0) return 0.9;
  return Math.min(1.15, 0.8 + Math.log10(days + 10) * 0.12);
}

export interface Row {
  slug: string; name: string; rank: number; implied_value_usd: number;
  farm_steps: string[]; category: string; chains: string[];
  tvl_usd: number; change_7d: number | null; watchlist: boolean;
  multiple: number; momentum_factor: number; base_value_usd: number;
  band_low_usd: number; band_high_usd: number;
  category_rank: number; category_size: number; category_percentile: number;
}

function farmSteps(p: Protocol, watchlist: boolean): string[] {
  const chain = p.chains[0] ?? 'its home chain';
  const size = p.tvl_usd >= 50_000_000 ? 'a meaningful but not whale-sized position'
    : 'a small early position you can afford to leave untouched';
  return [
    `Open ${p.name} on ${chain} from the protocol's official site only; verify the contract addresses against its own docs before connecting a wallet.`,
    `Deposit ${size} into the core ${p.category.toLowerCase()} product; pre-token points usually weight real usage over idle balances.`,
    `Use the product weekly in a genuine way: the snapshot shows ${p.change_7d === null ? 'no recorded' : `${p.change_7d.toFixed(1)}%`} 7-day TVL change, so sustained activity stands out while others leave.`,
    watchlist
      ? 'This protocol is on the $50M+ watchlist and records no token on DefiLlama; expect crowded farming and size for dilution.'
      : p.tvl_usd >= 50_000_000
        ? 'This protocol records no token on DefiLlama and sits outside the house watchlist despite its size; check why before sizing up.'
        : 'This protocol sits below the $50M watchlist floor and records no token on DefiLlama; early users are fewer, but so is the safety record.',
    'Track announcements from the protocol itself for a points program or token generation event; never claim through links sent by strangers.',
    'Re-check TVL and your share monthly; if momentum keeps falling for several weeks, withdraw and redeploy rather than farming a shrinking pool.',
  ];
}

export function buildRadar(snapshot: Snapshot) {
  const watch = new Set(snapshot.watchlist);
  const eligible = snapshot.protocols.filter(
    (p) => recordsNoToken(p) && !isWrappedProduct(p) && p.tvl_usd > 0,
  );
  const watchRows = eligible.filter((p) => watch.has(p.slug));
  const early = eligible
    .filter((p) => !watch.has(p.slug))
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .slice(0, 160);
  const picked = [...watchRows, ...early];

  const scored = picked.map((p) => {
    const multiple = CATEGORY_MULTIPLE[p.category] ?? 0.45;
    const momentum = momentumFactor(p.change_7d);
    const base = p.tvl_usd * multiple * maturityFactor(p.listed_at, snapshot.as_of);
    const implied = Math.max(1, Math.round(base * momentum));
    return { p, multiple, momentum, base: Math.round(base), implied };
  });
  scored.sort((a, b) => b.implied - a.implied || a.p.slug.localeCompare(b.p.slug));

  const byCategory = new Map<string, typeof scored>();
  for (const s of scored) {
    const list = byCategory.get(s.p.category) ?? [];
    list.push(s);
    byCategory.set(s.p.category, list);
  }

  const rows: Row[] = scored.map((s, i) => {
    const peers = byCategory.get(s.p.category)!;
    const catRank = peers.indexOf(s) + 1;
    return {
      slug: s.p.slug, name: s.p.name, rank: i + 1,
      implied_value_usd: s.implied,
      farm_steps: farmSteps(s.p, watch.has(s.p.slug)),
      category: s.p.category, chains: s.p.chains, tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d, watchlist: watch.has(s.p.slug),
      multiple: s.multiple, momentum_factor: Number(s.momentum.toFixed(3)),
      base_value_usd: s.base,
      band_low_usd: Math.round(s.implied * 0.6),
      band_high_usd: Math.round(s.implied * 1.7),
      category_rank: catRank, category_size: peers.length,
      category_percentile: Math.round((1 - (catRank - 1) / Math.max(1, peers.length)) * 100),
    };
  });

  return {
    board: rows,
    radar: {
      as_of: snapshot.as_of, source: snapshot.source,
      floor_usd: snapshot.floor_usd, rows,
      early_size: early.length,
      live_size: snapshot.protocols.length - eligible.length,
    },
  };
}

export function boardIssue(rows: Row[], snapshot: Snapshot): string | null {
  if (rows.length < 100) return `only ${rows.length} rows`;
  const slugs = new Set(rows.map((r) => r.slug));
  for (const slug of snapshot.watchlist) {
    if (!slugs.has(slug)) return `watchlist slug ${slug} missing`;
  }
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) {
      return 'implied value rises with rank';
    }
  }
  return null;
}

export function dataScript(radar: unknown): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}
