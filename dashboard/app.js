/* Token Radar dashboard (no network, no framework). Renders window.RADAR from
   data.js: ranked board, detail view (value breakdown, odds contributions,
   size-curve position, farm plan, farm verdict economics), live peers, ledger,
   model, evidence and integrity strip. Model radar-4 (lib/model.ts):
   ln(mcap) = A + B*ln(tvl); score = implied_mcap * peer_odds.
   Odds contributions come from row.odds_parts when the build provides them;
   without them the detail view says so instead of inventing a breakdown. */
(function () {
  var D = window.RADAR;
  if (!D) { document.getElementById('meta').textContent = 'No data loaded.'; return; }
  var M = D.model;

  function money(v) {
    if (v === null || v === undefined) return '—';
    var a = Math.abs(v);
    if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(v);
  }
  function pct(v) {
    if (v === null || v === undefined) return '—';
    return (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function ageText(d) { return d === null || d === undefined ? '—' : d >= 365 ? (d / 365).toFixed(1) + 'y' : d + 'd'; }
  function $(id) { return document.getElementById(id); }
  /* Verdict class, signed money and net/hour formatting for the farm economics. */
  function vcls(v) { return v === 'FARM' ? 'v-farm' : v === 'MARGINAL' ? 'v-marg' : 'v-skip'; }
  function sgnMoney(v) { if (v === null || v === undefined) return '—'; return (v < 0 ? '−' : '') + money(Math.abs(v)); }
  function nph(v) { if (v === null || v === undefined) return '—'; return (v < 0 ? '−$' : '$') + Math.abs(v).toFixed(0) + '/h'; }

  /* ---- header ---- */
  $('meta').textContent = 'Snapshot ' + D.as_of + ' · ' + D.rows.length + ' pre-token protocols ranked · floor $' + (D.floor_usd / 1e6) + 'M TVL · source: DefiLlama';
  $('stats').innerHTML =
    stat(D.rows.length, 'ranked') + stat(D.watchlist_size, 'watchlist') +
    stat(D.ledger.token_bearing, 'already trade') + stat(money(D.rows[0].implied_value_usd), 'top score');
  function stat(b, s) { return '<div class="stat"><b>' + b + '</b><span>' + s + '</span></div>'; }

  /* ---- method: the model, with its fitted numbers and its limits ---- */
  var v = M.value, o = M.odds;
  $('method-body').innerHTML =
    '<p><b>Score = implied market cap × peer odds.</b> Both parts are fitted on the snapshot itself, at run time, by the program that built this page — no name is ever special-cased.</p>' +
    '<div class="kv">' +
    '<div><b>ln(mcap) = ' + v.intercept.toFixed(2) + ' + ' + v.slope.toFixed(2) + ' · ln(TVL)</b><span>value curve (Huber), n=' + v.n + '</span></div>' +
    '<div><b>R² = ' + v.r2.toFixed(2) + '</b><span>held-out RMSE(log) ' + v.heldout_rmse.map(function (x) { return x.toFixed(2); }).join(' / ') + '</span></div>' +
    '<div><b>odds AUC ' + o.auc_heldout.map(function (x) { return x.toFixed(2); }).join(' / ') + '</b><span>held-out twice; in-sample ' + o.auc_insample.toFixed(2) + ' · Brier ' + o.brier_heldout.map(function (x) { return x.toFixed(2); }).join(' / ') + '</span></div>' +
    '<div><b>growth ×' + M.growth_weight + ', maturity 0.6–1.0</b><span>conservative priors (§3)</span></div>' +
    '</div>' +
    '<h3>1 · Implied market cap from the size curve</h3>' +
    '<p>The 128 protocols that record a market cap give a Huber (robust) fit of log market cap on log TVL: <code>ln(mcap) = ' + v.intercept.toFixed(3) + ' + ' + v.slope.toFixed(3) + ' · ln(TVL)</code>. ' +
    'The slope is below 1, so value grows slower than TVL — a $2B protocol is not worth ten times a $200M one. ' +
    'That curve is then tilted by the protocol\'s own figures: 7-day growth (clamped −60%…+120%, weight ' + M.growth_weight + ') and age (0.6 for a new listing, rising to 1.0 at 3 years). ' +
    'Honest limit: R² is only ' + v.r2.toFixed(2) + ' — TVL explains about a fifth of market-cap variance, so the curve is a peer multiple with wide error bars, not a price target. Held-out error is about ' + v.heldout_rmse[0].toFixed(1) + ' log points, i.e. a typical miss of several-fold either way.</p>' +
    '<h3>2 · Peer odds: how much it looks like the protocols that already trade</h3>' +
    '<p>A logistic regression (L2-regularised) predicts "records a token" from log TVL, log age, 7-day growth, chain count, category, the eight most common chains, log chain count, whether a listing date is recorded, and whether the protocol is off-list (rankable and above the $50M floor, but not on the watchlist — §6) — fitted on all 758 protocols. ' +
    'Held out twice by slug hash it scores AUC ' + o.auc_heldout.map(function (x) { return x.toFixed(2); }).join(' and ') + ' (Brier ' + o.brier_heldout.map(function (x) { return x.toFixed(2); }).join(' / ') + ') — clearly better than chance, far from certain. ' +
    'It is a peer-similarity score, not a launch prediction: a Risk Curator at $2.7B TVL can rank below a smaller Lending protocol because curators almost never record a token (13% do) while lenders usually do (79%). ' +
    'Two of the features earned their place in held-out tests: the chains a protocol runs on, and a missing listing date — 113 protocols record none, and 79% of them record a token against 51% of the rest. ' +
    'The candidates that failed are listed in §5 below.</p>' +
    '<h3>3 · Why growth and age use priors, not the raw fit</h3>' +
    '<p>On only 128 labelled protocols the fitted growth and age coefficients are unstable — growth flips sign across folds, age is near zero — so both use small, conservative priors instead of the raw coefficients.</p>' +
    '<h3>4 · What the board is</h3>' +
    '<p>Every rankable pre-token protocol (' + D.rows.length + ' rows): the 40 on the watchlist plus the ' + D.early_size + ' below the $50M floor the radar exists to find. ' +
    'Protocols whose token already trades are kept apart in the Live section below, at the market\'s own value — never mixed into the ranking. ' +
    'The ' + D.ledger.excluded_pre_token + ' pre-token protocols left out are wrapped, staked or bridged products of a token that already trades (WBTC is Bitcoin on Ethereum), exchange products, or versioned pools — a V2 of another protocol is not a launch of its own; they are counted in the ledger, not hidden.</p>' +
    '<h3>5 · What was kept, what was dropped — held out twice, by slug hash</h3>' +
    '<p>Baseline (log TVL, log age, growth, chain count, category dummies): AUC 0.730. <b>Kept:</b> top-8 chain indicators + log chain count (0.754 alone) and missing listing date (0.756 alone); together 0.773, and with the off-list indicator 0.786 (0.778 under the strict rule that fits the chain list on the training fold only — see §6). <b>Dropped:</b> category × log-TVL 0.726 (worse than baseline), TVL percentile in category 0.731, log-TVL squared 0.730, log-TVL × log-age 0.731, log-age squared 0.736 (noise), smoothed category rate instead of dummies 0.708, growth-missing 0.730 (only 4 nulls). ' +
    'The value curve was tested the same way: adding age, growth, category or chain terms left held-out RMSE(log) at 2.10–2.35 against 2.097 for the plain Huber curve, so the plain curve stayed; the shrunk category term was re-tested in v4 and dropped again (§6).</p>' +
    '<h3>6 · What v4 changed (radar-4)</h3>' +
    '<p><b>Kept: the off-list indicator.</b> Twenty rankable rows sit above the $50M floor without being on the house watchlist (Sentora, Polymarket International, CIAN and 17 more). ' +
    'Adding one binary feature — 1 for those rows, 0 otherwise — lifts held-out AUC on every test: 2-fold 0.774 → 0.786 (shipped build: 0.776 / 0.795), 3-fold 0.764 → 0.775, leave-one-category-out 0.735 → 0.740, and walk-forward (fit on protocols listed before a cutoff, test on those listed after) 0.652 → 0.666, improving at both cutoffs. ' +
    'Brier improves too (0.195 → 0.190). The fitted coefficient is ' + (o.beta[o.features.indexOf('off_list')] || 0).toFixed(2) + ', so an off-list row\'s odds roughly halve (mean 0.47 → 0.23). Against v3 the board moves at Spearman 0.949 — top 1 stays Veda, 8 of the top 10 stay — and all 15 rows that move more than 20 ranks are off-list rows, which is the feature doing its job. ' +
    'The walk-forward split is by DefiLlama listing date, not by token-launch date: the snapshot carries no launch date, so the split is by listing cohort and the features are snapshot-as-of.</p>' +
    '<p><b>Dropped: the shrunk category term in the value curve.</b> Re-tested under the same walk-forward harness, every variant loses: Huber + shrunk category residuals (k = 4/8/16) give walk-forward RMSE 2.19–2.22 against 2.166 for the plain curve, and ridge log-log + category dummies lose on 2-fold, 3-fold, 5-fold and leave-one-category-out (2.10–2.11 vs 2.085 5-fold). ' +
    'The one walk-forward "win" (ridge λ=30, 2.118 vs 2.166) is noise on test sets of 51 and 31 protocols. The value curve stays the plain Huber curve from v3.</p>' +
    '<p><b>New in v4:</b> a costed farm verdict on every row — net, net/hour, FARM / MARGINAL / SKIP at a stated $5,000 ticket and 7% drop share, with break-evens, an exit trigger and a sensitivity grid, in each detail view — plus the integrity strip above and this evidence section. ' +
    'The verdict is farming economics, not a launch claim: the biggest protocols are the worst farms at a $5,000 ticket, because a pro-rata slice of a $35M drop across $1.5B TVL is about $8 before costs.</p>';

  /* ---- evidence: the claims, up front, with the numbers that back them ---- */
  var E = D.economics;
  var aucMean = (o.auc_heldout[0] + o.auc_heldout[1]) / 2;
  var missX = Math.round(Math.exp(v.heldout_rmse[0]));
  $('evidence-body').innerHTML =
    '<div class="kv">' +
    '<div><b>' + aucMean.toFixed(2) + '</b><span>peer odds AUC, held out (2-fold mean)</span></div>' +
    '<div><b>×' + missX + '</b><span>typical value miss, held out</span></div>' +
    '<div><b>' + E.verdict_counts.farm + ' FARM</b><span>of ' + D.rows.length + ' rows worth farming at $5,000 / 7%</span></div>' +
    '<div><b>' + D.watchlist_size + '/' + D.watchlist_size + '</b><span>watchlist protocols on the board</span></div>' +
    '<div><b>' + D.ledger.total + '/' + D.ledger.total + '</b><span>protocols accounted for in the ledger</span></div>' +
    '<div><b>' + D.off_list_size + '</b><span>off-list rows above the floor (odds step-down)</span></div>' +
    '</div>' +
    '<p class="muted">' + D.ledger.ranked_pre_token + ' ranked + ' + D.ledger.excluded_pre_token + ' excluded pre-token + ' + D.ledger.token_bearing + ' already trading = ' + D.ledger.total + '. The board below is those ' + D.ledger.ranked_pre_token + ' rows; the live section shows the trading peers at market value.</p>' +
    '<h3>Model, in one table</h3>' +
    '<div class="tablewrap"><table><thead><tr><th>Part</th><th>Fitted claim</th><th>Held-out check</th></tr></thead><tbody>' +
    '<tr><td>Value curve</td><td>ln(mcap) = ' + v.intercept.toFixed(2) + ' + ' + v.slope.toFixed(2) + ' · ln(TVL), n=' + v.n + ', R² ' + v.r2.toFixed(2) + '</td><td>RMSE(log) ' + v.heldout_rmse.map(function (x) { return x.toFixed(2); }).join(' / ') + ' — a typical miss of ×' + missX + '</td></tr>' +
    '<tr><td>Peer odds</td><td>logistic, ' + o.features.length + ' features incl. off-list</td><td>AUC ' + o.auc_heldout.map(function (x) { return x.toFixed(2); }).join(' / ') + ' · Brier ' + o.brier_heldout.map(function (x) { return x.toFixed(2); }).join(' / ') + '</td></tr>' +
    '<tr><td>Off-list</td><td>coefficient ' + (o.beta[o.features.indexOf('off_list')] || 0).toFixed(2) + ' on ' + D.off_list_size + ' rows above the floor, not on the watchlist</td><td>kept on 2-fold + 3-fold + LOCO + walk-forward (§6)</td></tr>' +
    '<tr><td>Farm verdict</td><td>' + E.verdict_counts.farm + ' FARM · ' + E.verdict_counts.marginal + ' MARGINAL · ' + E.verdict_counts.skip + ' SKIP at $5,000 / 7%</td><td>recomputable per row — change ticket and drop share in any detail view</td></tr>' +
    '</tbody></table></div>';

  /* ---- integrity: recompute the board's checks here, in this browser ---- */
  function fnv1a(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  var chk = fnv1a(D.rows.map(function (r) { return r.slug + ':' + r.rank + ':' + r.implied_value_usd; }).join('|'));
  var ranksOk = D.rows.every(function (r, i) { return r.rank === i + 1; });
  var nonInc = D.rows.every(function (r, i) { return i === 0 || r.implied_value_usd <= D.rows[i - 1].implied_value_usd; });
  var wlCount = D.rows.filter(function (r) { return r.watchlist; }).length;
  var ledOk = D.ledger.ranked_pre_token + D.ledger.excluded_pre_token + D.ledger.token_bearing === D.ledger.total;
  var totalImplied = D.rows.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
  var checks = [
    [D.rows.length === D.board_size, D.rows.length + ' / ' + D.board_size + ' rows'],
    [ranksOk, 'ranks 1..' + D.rows.length + ' in order'],
    [nonInc, 'implied values non-increasing'],
    [chk === D.checksum, 'checksum ' + chk + (chk === D.checksum ? ' matches the build' : ' MISMATCH (build says ' + D.checksum + ')')],
    [wlCount === D.watchlist_size, 'watchlist ' + wlCount + ' / ' + D.watchlist_size],
    [ledOk, 'ledger ' + D.ledger.total + ' / ' + D.ledger.total],
  ];
  $('integrity-body').innerHTML =
    '<div class="checks">' + checks.map(function (c) { return '<span class="check ' + (c[0] ? 'ok' : 'bad') + '">' + (c[0] ? '✓ ' : '✗ ') + esc(c[1]) + '</span>'; }).join('') + '</div>' +
    '<p class="muted sm">Total implied value across the board: ' + money(totalImplied) + '. The checksum is an FNV-1a hash over every row\'s slug, rank and implied value — recomputed here from the data file, so a table edited after the build would fail it.</p>';

  /* ---- ledger ---- */
  var L = D.ledger;
  $('ledger').innerHTML =
    '<div class="kv">' +
    '<div><b>' + L.ranked_pre_token + '</b><span>ranked pre-token (board)</span></div>' +
    '<div><b>' + L.excluded_pre_token + '</b><span>pre-token, excluded: exchanges + versioned pools</span></div>' +
    '<div><b>' + L.token_bearing + '</b><span>record a token (24 shown in Live)</span></div>' +
    '<div><b>' + L.total + '</b><span>total protocols in the snapshot</span></div>' +
    '</div><p class="muted">' + L.ranked_pre_token + ' + ' + L.excluded_pre_token + ' + ' + L.token_bearing + ' = ' + L.total + '. Nothing is dropped without being counted.</p>';

  /* ---- filters ---- */
  var cats = [...new Set(D.rows.map(function (r) { return r.category || '—'; }))].sort();
  var chains = [...new Set(D.rows.flatMap(function (r) { return r.chains; }))].sort();
  $('cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');

  var state = { q: '', cat: '', chain: '', list: '', view: 'pre', sort: 'score', sel: null };
  function applyHash() {
    var h = new URLSearchParams(location.hash.slice(1));
    if (h.get('detail')) state.sel = h.get('detail');
    if (h.get('cat')) { state.cat = h.get('cat'); $('cat').value = state.cat; }
    if (h.get('wl')) { state.list = 'wl'; $('list').value = 'wl'; }
    if (h.get('list')) { state.list = h.get('list'); $('list').value = state.list; }
    if (h.get('shot')) state.shot = h.get('shot');
  }
  /* Numeric sort key for the verdict column: net/hour at the stated ticket. */
  D.rows.forEach(function (r) { r.net_per_hour = r.verdict ? r.verdict.net_per_hour_usd : -1e18; });
  var PRE_KEY = { score: 'implied_value_usd', tvl: 'tvl_usd', odds: 'odds', verdict: 'net_per_hour', growth: 'change_7d', age: 'age_days' };
  var LIVE_KEY = { score: 'mcap_usd', tvl: 'tvl_usd', odds: 'mcap_usd', growth: 'change_7d', age: 'tvl_usd' };
  function filtered() {
    var q = state.q.toLowerCase();
    var live = state.view === 'live';
    var src = live ? D.live : D.rows;
    var rows = src.filter(function (r) {
      if (!live && state.list === 'wl' && !r.watchlist) return false;
      if (!live && state.list === 'offlist' && !r.off_list) return false;
      if (!live && state.list === 'early' && r.watchlist) return false;
      if (state.cat && (r.category || '—') !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (q && (r.name + ' ' + r.slug).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = (live ? LIVE_KEY : PRE_KEY)[state.sort] || 'implied_value_usd';
    rows.sort(function (a, b) { return (b[key] === null ? -1e18 : b[key]) - (a[key] === null ? -1e18 : a[key]); });
    return { rows: rows, live: live };
  }
  var HEAD_PRE = [['rank', '#'], ['name', 'Protocol'], ['tvl', 'TVL'], ['growth', '7d'], ['age', 'Age'], ['mcap', 'Implied mcap'], ['odds', 'Peer odds'], ['score', 'Score'], ['verdict', 'Verdict'], ['', 'List']];
  var HEAD_LIVE = [['name', 'Protocol'], ['cat', 'Category'], ['tvl', 'TVL'], ['score', 'Market cap'], ['ratio', 'mcap / TVL'], ['growth', '7d']];
  function headHtml() {
    var head = state.view === 'live' ? HEAD_LIVE : HEAD_PRE;
    var act = { score: ['score', 'mcap', 'rank', 'name'], tvl: ['tvl'], growth: ['growth'], age: state.view === 'live' ? ['tvl'] : ['age'], verdict: ['verdict'], odds: state.view === 'live' ? ['score'] : ['odds'] }[state.sort] || [];
    return '<tr>' + head.map(function (h) {
      var k = h[0], sorted = act.indexOf(k) >= 0;
      return '<th' + (k ? ' data-k="' + k + '"' : '') + (sorted ? ' class="sorted"' : '') + '>' + h[1] + (sorted ? ' ↓' : '') + '</th>';
    }).join('') + '</tr>';
  }
  function render() {
    var f = filtered();
    var rows = f.rows;
    $('board-title').innerHTML = f.live
      ? 'Already trading <span class="tag">market value, not a model claim</span>'
      : 'Ranked board <span class="tag">pre-token only</span>';
    $('count').textContent = rows.length + ' of ' + (f.live ? D.live.length + ' already-trading protocols' : D.rows.length + ' pre-token protocols') + ' shown';
    $('board').querySelector('thead').innerHTML = headHtml();
    $('board').querySelector('tbody').innerHTML = rows.map(function (r) {
      var g = r.change_7d;
      if (f.live) {
        return '<tr data-slug="' + esc(r.slug) + '" data-live="1"><td><b>' + esc(r.name) + '</b><br><span class="muted">' + esc(r.slug) + '</span></td>' +
          '<td>' + esc(r.category || '—') + '</td><td class="num">' + money(r.tvl_usd) + '</td>' +
          '<td class="num">' + money(r.mcap_usd) + '</td>' +
          '<td class="num">' + (r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + '×' : '—') + '</td>' +
          '<td class="num ' + (g === null ? '' : g >= 0 ? 'up' : 'down') + '">' + pct(g) + '</td></tr>';
      }
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '>' +
        '<td>' + r.rank + '</td>' +
        '<td><b>' + esc(r.name) + '</b><br><span class="muted">' + esc(r.slug) + ' · ' + esc(r.category || '—') + '</span></td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num ' + (g === null ? '' : g >= 0 ? 'up' : 'down') + '">' + pct(g) + '</td>' +
        '<td class="num">' + ageText(r.age_days) + '</td>' +
        '<td class="num">' + money(r.implied_mcap_usd) + '</td>' +
        '<td class="num">' + r.odds.toFixed(2) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td class="num"><span class="' + vcls(r.verdict.verdict) + '">' + r.verdict.verdict + '</span><br><span class="muted">' + nph(r.verdict.net_per_hour_usd) + '</span></td>' +
        '<td>' + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : r.off_list ? '<span class="badge-off">OFF-LIST</span>' : '<span class="pill">' + esc(r.chains[0] || '') + '</span>') + '</td></tr>';
    }).join('');
    if (state.sel) showDetail(state.sel);
  }

  /* ---- odds breakdown: logit contributions per feature group ---- */
  function oddsBars(r) {
    var parts = r.odds_parts;
    if (!parts || !parts.length) {
      return '<p class="muted">Per-feature odds contributions are not in this data file — the build adds <code>odds_parts</code> to each row (logit contributions summing to logit(odds)).</p>';
    }
    var mx = 0;
    parts.forEach(function (p) { mx = Math.max(mx, Math.abs(p[1])); });
    var logit = Math.log(r.odds / (1 - r.odds));
    var html = '<div class="bars">' + parts.map(function (p) {
      var w = mx ? Math.round(Math.abs(p[1]) / mx * 100) : 0;
      return '<div class="bar"><span class="bl">' + esc(p[0]) + '</span><span class="bt"><span class="bf ' + (p[1] >= 0 ? 'pos' : 'neg') + '" style="display:block;width:' + w + '%"></span></span><span class="bv">' + (p[1] >= 0 ? '+' : '') + p[1].toFixed(2) + '</span></div>';
    }).join('') + '</div>';
    return html + '<p class="muted sm">Parts are logit contributions and sum to logit(odds) = ' + logit.toFixed(2) + ' (odds ' + r.odds.toFixed(2) + '). Positive lifts the odds, negative lowers them.</p>';
  }

  /* ---- size curve: live peers (market cap) vs the fitted curve, log-log SVG ---- */
  function sizePlot(r) {
    var pts = D.live.filter(function (x) { return x.tvl_usd > 0 && x.mcap_usd > 0; });
    if (pts.length < 3) return '';
    var l10 = function (x) { return Math.log10(x); };
    var xs = pts.map(function (x) { return l10(x.tvl_usd); }).concat([l10(r.tvl_usd)]);
    var ys = pts.map(function (x) { return l10(x.mcap_usd); }).concat([l10(r.implied_mcap_usd)]);
    var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs));
    var y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
    if (x1 <= x0) x1 = x0 + 1;
    if (y1 <= y0) y1 = y0 + 1;
    var W = 560, H = 200, pl = 46, pr = 12, pt = 10, pb = 24;
    var X = function (x) { return pl + (l10(x) - x0) / (x1 - x0) * (W - pl - pr); };
    var Y = function (y) { return pt + (y1 - l10(y)) / (y1 - y0) * (H - pt - pb); };
    var tick = function (p) { return ['$10K', '$100K', '$1M', '$10M', '$100M', '$1B', '$10B', '$100B', '$1T'][p - 4] || '$' + Math.pow(10, p); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '">';
    for (var p = x0; p <= x1; p++) {
      var gx = pl + (p - x0) / (x1 - x0) * (W - pl - pr);
      var anchor = p === x1 ? 'end' : p === x0 ? 'start' : 'middle';
      s += '<line x1="' + gx.toFixed(1) + '" y1="' + pt + '" x2="' + gx.toFixed(1) + '" y2="' + (H - pb) + '" stroke="#232a36"/>' +
        '<text x="' + gx.toFixed(1) + '" y="' + (H - 8) + '" fill="#8b94a3" font-size="10" text-anchor="' + anchor + '">' + tick(p) + '</text>';
    }
    for (var q = y0; q <= y1; q++) {
      var gy = pt + (y1 - q) / (y1 - y0) * (H - pt - pb);
      s += '<line x1="' + pl + '" y1="' + gy.toFixed(1) + '" x2="' + (W - pr) + '" y2="' + gy.toFixed(1) + '" stroke="#232a36"/>' +
        '<text x="' + (pl - 6) + '" y="' + (gy + 3).toFixed(1) + '" fill="#8b94a3" font-size="10" text-anchor="end">' + tick(q) + '</text>';
    }
    var curve = '';
    for (var i = 0; i <= 24; i++) {
      var lx = x0 + (x1 - x0) * i / 24, tx = Math.pow(10, lx);
      var my = Math.exp(v.intercept + v.slope * Math.log(tx));
      curve += (i ? 'L' : 'M') + X(tx).toFixed(1) + ' ' + Y(my).toFixed(1);
    }
    s += '<path d="' + curve + '" fill="none" stroke="#e8b64c" stroke-width="2"/>';
    pts.forEach(function (x) {
      s += '<circle cx="' + X(x.tvl_usd).toFixed(1) + '" cy="' + Y(x.mcap_usd).toFixed(1) + '" r="3" fill="#8b94a3"/>';
    });
    s += '<circle cx="' + X(r.tvl_usd).toFixed(1) + '" cy="' + Y(r.implied_mcap_usd).toFixed(1) + '" r="6" fill="none" stroke="#2dd4a7" stroke-width="2"/>' +
      '<circle cx="' + X(r.tvl_usd).toFixed(1) + '" cy="' + Y(r.implied_mcap_usd).toFixed(1) + '" r="3" fill="#2dd4a7"/></svg>';
    return '<div class="plot">' + s + '<p class="cap">Log–log: grey dots are ' + pts.length + ' live peers at market cap; gold line is the fitted curve. The ring is ' + esc(r.name) + ' at its implied mcap.</p></div>';
  }

  /* ---- farm verdict economics: the same arithmetic as lib/model.ts, on the row's own figures ---- */
  function economicsVerdict(r, ticket, drop) {
    var E = D.economics;
    var hold = r.hold_days;
    var nTx = 1 + Math.ceil(hold / 7) + 1;
    var gas = nTx * (r.chains[0] === 'Ethereum' ? E.gas_eth_per_tx : E.gas_other_per_tx);
    var tbill = ticket * E.tbill_rate * (hold / 365);
    var hours = 0.25 + (hold / 7) * (10 / 60) + 10 / 60 + 10 / 60 + 5 / 60 + (r.chains.length > 1 ? 20 / 60 : 0);
    var gross = r.implied_value_usd * drop * (ticket / r.tvl_usd);
    var net = gross - gas - tbill;
    var nphv = net / hours;
    var verdict = nphv >= E.hurdle_per_hour ? 'FARM' : net >= 0 ? 'MARGINAL' : 'SKIP';
    var slice = r.implied_value_usd * (ticket / r.tvl_usd);
    var beDrop = slice > 0 ? (gas + tbill) / slice : 1;
    var beVal = drop * (ticket / r.tvl_usd) > 0 ? (gas + tbill) / (drop * (ticket / r.tvl_usd)) : 0;
    return { verdict: verdict, net: net, nph: nphv, gross: gross, gas: gas, tbill: tbill, hours: hours, beDrop: beDrop, beVal: beVal, exitTvl: r.tvl_usd * (1 - E.exit_drop_pct / 100) };
  }
  function verdictHtml(r, ticket, drop) {
    var E = D.economics;
    var x = economicsVerdict(r, ticket, drop);
    var beDropTxt = x.beDrop > 1 ? '&gt;100%' : (x.beDrop * 100).toFixed(1) + '%';
    var grid = '<table class="sens"><thead><tr><th>drop \\ ticket</th>' + E.tickets.map(function (t) { return '<th class="num">$' + (t / 1000) + 'K</th>'; }).join('') + '</tr></thead><tbody>' +
      E.drops.map(function (d) {
        return '<tr><td>' + (d * 100).toFixed(1) + '%</td>' + E.tickets.map(function (t) {
          var c = economicsVerdict(r, t, d);
          return '<td class="num"><span class="' + vcls(c.verdict) + '">' + c.verdict + '</span> ' + nph(c.nph) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
    return '<p><b class="' + vcls(x.verdict) + '">' + x.verdict + '</b> at a $' + ticket.toLocaleString() + ' ticket and a ' + (drop * 100).toFixed(1) + '% drop share, over a ' + r.hold_days + '-day hold. ' +
      'Expected gross is the pro-rata slice of an assumed drop — implied value × drop share × (ticket / TVL) — minus gas and the T-bill yield forgone on the ticket. ' +
      'FARM means net of at least $' + E.hurdle_per_hour + '/hour; MARGINAL means net ≥ $0; otherwise SKIP. The plan\'s $50–$250 capital is the minimum qualifying position; this verdict prices a stated ticket instead.</p>' +
      '<div class="kv">' +
      '<div><b>' + sgnMoney(x.net) + '</b><span>net (gross ' + sgnMoney(x.gross) + ' − gas $' + x.gas.toFixed(0) + ' − T-bill ' + sgnMoney(x.tbill) + ')</span></div>' +
      '<div><b>' + nph(x.nph) + '</b><span>net per hands-on hour (' + x.hours.toFixed(1) + 'h)</span></div>' +
      '<div><b>' + beDropTxt + '</b><span>break-even drop share</span></div>' +
      '<div><b>' + money(x.beVal) + '</b><span>break-even launch value</span></div>' +
      '<div><b>' + money(x.exitTvl) + '</b><span>exit trigger: TVL after a ' + E.exit_drop_pct.toFixed(1) + '% weekly drop</span></div>' +
      '</div>' +
      '<h3>Sensitivity: verdict × net/hour by drop share and ticket</h3>' + grid;
  }

  function showDetail(slug) {
    var r = D.rows.find(function (x) { return x.slug === slug; });
    if (!r) {
      var lv = D.live.find(function (x) { return x.slug === slug; });
      if (!lv) { $('detail-body').innerHTML = '<p class="muted">Protocol not found.</p>'; return; }
      state.sel = slug;
      $('detail-body').innerHTML =
        '<h3>' + esc(lv.name) + ' <span class="muted">· ' + esc(lv.slug) + '</span></h3>' +
        '<p>' + esc(lv.category || 'No category') + ' · ' + lv.chains.map(esc).join(', ') + '</p>' +
        '<div class="kv"><div><b>' + money(lv.tvl_usd) + '</b><span>TVL</span></div>' +
        '<div><b>' + money(lv.mcap_usd) + '</b><span>market cap (market value)</span></div>' +
        '<div><b>' + (lv.mcap_usd && lv.tvl_usd ? (lv.mcap_usd / lv.tvl_usd).toFixed(2) + '×' : '—') + '</b><span>mcap / TVL</span></div></div>' +
        '<p class="muted">Already trading: no model score and no farm plan — its market cap is the market\'s own value, and it is one of the peers the curve and the odds model were fitted on.</p>';
      return;
    }
    state.sel = slug;
    var g = r.change_7d;
    $('detail-body').innerHTML =
      '<h3>' + esc(r.name) + ' <span class="muted">#' + r.rank + ' · ' + esc(r.slug) + '</span>' + (r.watchlist ? ' <span class="badge">WATCHLIST</span>' : '') + (r.off_list ? ' <span class="badge-off">OFF-LIST</span>' : '') + '</h3>' +
      '<p>' + esc(r.category || 'No category') + ' · ' + r.chains.map(esc).join(', ') + ' · listed ' + (r.listed_at || 'unknown') + '</p>' +
      '<div class="kv">' +
      '<div><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div><b class="' + (g === null ? '' : g >= 0 ? 'up' : 'down') + '">' + pct(g) + '</b><span>7-day TVL change</span></div>' +
      '<div><b>' + ageText(r.age_days) + '</b><span>tracked age</span></div>' +
      '<div><b>' + money(r.implied_mcap_usd) + '</b><span>implied mcap (size curve)</span></div>' +
      '<div><b>' + r.odds.toFixed(2) + '</b><span>peer odds</span></div>' +
      '<div><b>' + money(r.implied_value_usd) + '</b><span>score = mcap × odds</span></div>' +
      '<div><b class="' + vcls(r.verdict.verdict) + '">' + r.verdict.verdict + '</b><span>farm verdict · net ' + sgnMoney(r.verdict.net_usd) + ' · ' + nph(r.verdict.net_per_hour_usd) + '</span></div>' +
      '</div>' +
      '<p class="muted">Multipliers: growth ×' + r.growth_multiplier.toFixed(2) + ', maturity ×' + r.maturity_multiplier.toFixed(2) +
      '. The score is the ranking; the implied mcap alone would rank this protocol ' +
      (D.rows.filter(function (x) { return x.implied_mcap_usd > r.implied_mcap_usd; }).length + 1) + 'th by size.</p>' +
      '<div class="split"><div><h3>Why these odds</h3>' + oddsBars(r) + '</div><div><h3>Where it sits on the size curve</h3>' + sizePlot(r) + '</div></div>' +
      '<h3>Farm verdict</h3>' +
      '<div class="controls"><label>Ticket <select id="v-ticket"><option value="1000">$1,000</option><option value="5000" selected>$5,000</option><option value="25000">$25,000</option></select></label>' +
      '<label>Drop share <select id="v-drop"><option value="0.035">3.5%</option><option value="0.07" selected>7%</option><option value="0.14">14%</option></select></label></div>' +
      '<div id="verdict-block">' + verdictHtml(r, E.ticket_default, E.drop_default) + '</div>' +
      '<h3>Farm plan</h3><ol class="steps">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="note">Farm plans are generated from this protocol\'s own record (category, chains, TVL, age). Never pay to claim an airdrop; claim only from links the protocol itself publishes.</p>';
    var vt = $('v-ticket'), vd = $('v-drop');
    if (vt && vd) {
      var reVerdict = function () { $('verdict-block').innerHTML = verdictHtml(r, parseFloat(vt.value), parseFloat(vd.value)); };
      vt.addEventListener('change', reVerdict);
      vd.addEventListener('change', reVerdict);
    }
    document.querySelectorAll('#board tbody tr').forEach(function (tr) { tr.classList.toggle('sel', tr.dataset.slug === slug); });
  }

  /* ---- live table ---- */
  $('live').querySelector('tbody').innerHTML = D.live.map(function (r) {
    return '<tr><td><b>' + esc(r.name) + '</b><br><span class="muted">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.category || '—') + '</td><td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num">' + money(r.mcap_usd) + '</td>' +
      '<td class="num">' + (r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + '×' : '—') + '</td>' +
      '<td class="num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down') + '">' + pct(r.change_7d) + '</td></tr>';
  }).join('');

  /* ---- events ---- */
  $('q').addEventListener('input', function (e) { state.q = e.target.value; render(); });
  $('cat').addEventListener('change', function (e) { state.cat = e.target.value; render(); });
  $('chain').addEventListener('change', function (e) { state.chain = e.target.value; render(); });
  $('list').addEventListener('change', function (e) { state.list = e.target.value; render(); });
  $('view').addEventListener('change', function (e) { state.view = e.target.value; render(); });
  $('sort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });
  $('board').addEventListener('click', function (e) {
    var th = e.target.closest('th[data-k]');
    if (th) {
      var k = th.dataset.k;
      state.sort = { rank: 'score', name: 'score', tvl: 'tvl', growth: 'growth', age: 'age', mcap: 'score', odds: 'odds', verdict: 'verdict', score: 'score', cat: 'score', ratio: 'score' }[k] || 'score';
      $('sort').value = state.sort; render(); return;
    }
    var tr = e.target.closest('tr[data-slug]');
    if (tr) { showDetail(tr.dataset.slug); $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  window.addEventListener('hashchange', function () { applyHash(); render(); });

  applyHash();
  render();
  /* Screenshot mode (#shot=...): hide sections above the shot's subject via CSS, no scrolling. */
  if (state.shot) document.body.classList.add('shot-' + state.shot);
})();
