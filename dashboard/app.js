const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const money = (v) => v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B`
  : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}K`;
const pct = (v) => v === null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;

$('meta').textContent =
  `Snapshot ${R.as_of} · ${R.rows.length} ranked rows · ${R.early_size} early below the $50M floor · source: ${R.source}`;

const cats = [...new Set(R.rows.map((r) => r.category))].sort();
for (const c of cats) {
  const o = document.createElement('option');
  o.value = c; o.textContent = c;
  $('cat').appendChild(o);
}

let active = null;

function filtered() {
  const q = $('q').value.toLowerCase();
  return R.rows.filter((r) =>
    (!$('cat').value || r.category === $('cat').value) &&
    (!$('watch').checked || r.watchlist) &&
    (!$('rising').checked || (r.change_7d ?? -1) > 0) &&
    (!q || `${r.name} ${r.category} ${r.chains.join(' ')}`.toLowerCase().includes(q)));
}

function detail(r) {
  active = r.slug;
  $('detail').innerHTML = `
    <h2>#${r.rank} ${r.name}${r.watchlist ? '<span class="badge">watchlist</span>' : ''}</h2>
    <p class="small">${r.category} · ${r.chains.join(', ')} · records no token on DefiLlama</p>
    <div class="kv"><span>Implied value (band)</span><b>${money(r.band_low_usd)} – ${money(r.band_high_usd)}</b></div>
    <div class="kv"><span>Base implied value</span><b>${money(r.implied_value_usd)}</b></div>
    <div class="kv"><span>TVL</span><b>${money(r.tvl_usd)}</b></div>
    <div class="kv"><span>7-day TVL change</span><b class="${(r.change_7d ?? 0) >= 0 ? 'up' : 'down'}">${pct(r.change_7d)}</b></div>
    <div class="kv"><span>Momentum adjustment</span><b>${r.momentum_factor.toFixed(2)}× on ${money(r.base_value_usd)}</b></div>
    <div class="kv"><span>Category rank</span><b>#${r.category_rank} of ${r.category_size} (${r.category_percentile}th pct)</b></div>
    <h3>How to farm it</h3>
    <ol>${r.farm_steps.map((s) => `<li>${s}</li>`).join('')}</ol>`;
  render();
}

function render() {
  const rows = filtered().slice(0, 60);
  $('board').innerHTML = rows.map((r) => `
    <div class="row ${r.slug === active ? 'active' : ''}" data-slug="${r.slug}">
      <div class="rank">${r.rank}</div>
      <div><div class="name">${r.name}${r.watchlist ? '<span class="badge">$50M+</span>' : ''}</div>
      <div class="small">${r.category} · ${r.chains.slice(0, 3).join(', ')}</div></div>
      <div><b>${money(r.implied_value_usd)}</b><div class="small">band ${money(r.band_low_usd)}–${money(r.band_high_usd)}</div></div>
      <div>${money(r.tvl_usd)}<div class="small">TVL</div></div>
      <div class="${(r.change_7d ?? 0) >= 0 ? 'up' : 'down'}">${pct(r.change_7d)}<div class="small">7d · ${r.momentum_factor.toFixed(2)}×</div></div>
      <div>#${r.category_rank}/${r.category_size}<div class="small">in category</div></div>
    </div>`).join('') ||
    '<p class="small">No protocols match this filter.</p>';
  for (const el of document.querySelectorAll('.row')) {
    el.addEventListener('click', () =>
      detail(R.rows.find((r) => r.slug === el.dataset.slug)));
  }
}

for (const id of ['q', 'cat', 'watch', 'rising']) {
  $(id).addEventListener('input', render);
}

// Deep links for screenshots: ?detail=<rank> opens that row, ?cat= filters.
const params = new URLSearchParams(location.search);
if (params.get('cat')) $('cat').value = params.get('cat');
if (params.get('rising')) $('rising').checked = true;
render();
const startRank = Number(params.get('detail') ?? 1);
detail(R.rows.find((r) => r.rank === startRank) ?? R.rows[0]);
