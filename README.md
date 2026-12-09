# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/RedShadow135/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/RedShadow135/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Pre-token protocols ranked by odds-weighted conditional value, fitted on the sealed snapshot. Model radar-5.1 keeps the radar-5 value/odds model (Huber size curve, median leave-one-out miss ×3.45; logistic peer odds with off-list indicator and top-16 chain presence, AUC 0.791 held-out 2-fold mean) and rebuilds the decision layer: strict semantics for conditional implied mcap, snapshot-status peer odds, odds-weighted score and expected gross; one ticket/drop-share/horizon contract shared by farm verdict and plan; an unverified actionability/eligibility gate on every detail; bootstrap rank ranges, predictive bands and nearest priced peers; calibration evidence; all/not-ranked audit; pinned comparison with local persistence; keyboard-accessible board; metadata-rich JSON export; and browser-recomputed integrity checks. See the dashboard method section for details.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
