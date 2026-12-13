# Pre-Token Radar

A make.fun Token Radar entry: 200 protocols that record no token on
DefiLlama, ranked by **momentum-adjusted implied value** with
**category-relative ranking** and an explicit value band per row.

Why: a naive TVL × multiple board crowns shrinking giants — most top
watchlist rows were losing TVL in the snapshot week. Here the 7-day TVL
change scales implied value (clamped, factor 0.55×–1.45×), every row
shows its rank and percentile inside its own category, and implied value
is a band (0.6×–1.7×), not false precision.

Run: `MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>`
(Node 22+, standard library only, no network.)

“Records no token” is DefiLlama's record, not proof none exists.
Not financial advice.
