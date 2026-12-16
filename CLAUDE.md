# CLAUDE.md

Guidance for Claude when working in this repository.

## What this is

A Node.js Monte Carlo simulator for the **SMG Cup**, a school football tournament where the teams are school classes (`12G`, `11B`, `9AGD`, …). It:

- rates teams with Elo,
- replays the played results,
- simulates the rest of the season hundreds of thousands of times,
- reports qualification and cup-winning chances in the console (`res.txt`) and in an HTML report (`tournament-results.html`).

The user enters results by hand each week and is in `11B` (`FAVORITE_TEAM`). No dependencies: Node.js built-ins only. The environment is Windows (PowerShell and Git Bash).

## Commands

```bash
node tournament.js        # full run: validate → tables → simulations → cup odds → history → scenarios → HTML
node tournament.js > res.txt   # same, saving console output (res.txt is committed)
node exportRatings.js     # current ratings → current-ratings.csv/.json (no simulations)
node backfillHistory.js   # add missing history.json entries (pre-season, end of each round); --force recomputes
```

A full run takes about 3½ minutes, mostly in the scenario search (the 500k simulations themselves are quick). Before telling the user something works, check that a run exits cleanly and that `res.txt` contains no `NaN` or `undefined`.

## Season 2026/27 format

- **18 teams** in **3 pots of 6**. 4 rounds of 9 matches; each team plays 4.
- **League phase:** one table, ordered by the official rules: points → goal difference → head-to-head → goals scored → yellow cards. There's no card data, so rating stands in for yellow cards. Head-to-head is a mini-table of the matches between the tied teams (points, then goal difference); it only applies if they met. All ranking goes through `rankTeams` in `standings.js`, so every simulated run keeps its match scores.
- **Places 1–4:** straight to the quarter-finals.
- **Places 5–12:** one-match playoffs (5v12, 6v11, 7v10, 8v9).
- **Places 13–18:** eliminated.
- **Knockout:** two-legged quarter-finals (1st v 8/9 winner, 2nd v 7/10, 3rd v 6/11, 4th v 5/12) and semi-finals (QF1 v QF4, QF2 v QF3), then a one-match final and third-place match. The user confirmed this bracket. Level results go to penalties, modelled as a coin flip.
- **Pots** were worked out from the draw structure (the only assignment that fits): R1 is pot 1 v 3 and pot 2 v 2, R2 is 1 v 2 and 3 v 3, R3 is 1 v 1 and 2 v 3, R4 is mixed.
- **Last season** (16 teams, 4 pots) is archived in `archive/2025-26/`. Its `data.js` uses literal ratings and doesn't load `config.js`.

## Files

| File | Role |
|---|---|
| `tournament.js` | Entry point. Each step is switched on/off by flags at the top of `config.js`. |
| `config.js` | All settings. Switches first (`SHOW_*`, `RUN_SIMULATIONS`, `RUN_SCENARIOS`, `RUN_KNOCKOUT`, `SAVE_HISTORY`, `GENERATE_HTML`), then model parameters. |
| `data.js` | `TEAMS` (`name`, `pot`, `initialRating`, optional `guessedRating: true`) and `FIXTURES` (`[home, away, homeGoals, awayGoals]`, `null, null` = unplayed). **Fixtures must stay in round order, 9 per round**: rounds and "current week" are worked out from the order. Comments explain each starting rating. |
| `standings.js` | `rankTeams(teams, matches)`: the league-table order, including the head-to-head tiebreak. |
| `simulation.js` | `RatingSystem` (Elo, expected goals, Poisson match simulation, exact outcome probabilities) and `Tournament` (replays results, `runSimulations`, `simulateKnockout`, scenario search, `getScheduleDifficulty`, `makeSimTeams` for rating uncertainty). |
| `exportText.js` | Console output, including cup odds, exact playoff opponents and schedule difficulty. |
| `exportHTML.js` + `styles.css` | HTML report (dark theme). Inlines `historyChart.js` and `sortableTables.js` by reading them with `fs`. Includes "How Many Points Do You Need?" (`generatePointsNeededHTML`): for each final points total, the share of simulated team-seasons that went direct / to the playoffs / out, plus the fewest points for 50% and 95% chances. Colours are an ordinal blue ramp `#9dc8f7` / `#338ced` / `#1757ac`, validated on the `#111928` section surface. |
| `exportCards.js` | Instagram cards (1080×1350) in `cards/<theme>/` (gitignored), about 75 per run. League-wide: projection table, chance by final points (top 4 / top 12), win or lose? (top 4 / top 12), risers & fallers since the last completed round (top 4 / top 12, from `history.json`), odds over the season (top 4 / cup), most likely play-off ties, projected bracket (seeds by average finish, favourites advance, tie odds by 6,000 replays), where each team can still finish (exact on points once ≤11 matches are left, else "seen in a simulation"), who can clinch this round (safe points check; skipped when nobody can), tough opponents vs goal difference per match. Per match: forecast for each open match of the current round, full-time card for each played match of the latest round (pre-match odds from `matchHistory` ratings). Per team: team card, who should X root for? (picks top 4 or top 12, whichever is still open), likely knockout opponents. Themes `night` / `paper` / `clean` (`CARD_THEMES`); the user chose **paper**. PNGs come from headless Edge (`msedge.exe` returns before the file is written, so the script waits for it). `node exportCards.js --sims 100000` runs it alone in under a minute; `node exportCards.js --rerender` re-applies `CARD_HANDLE` / `CARD_BRAND` / `CARD_TAGLINE` to the existing HTML and re-renders the PNGs without simulating (handle: `@smgfootball.meets.data`); `cards/index.html` is a gallery. Needs from `runSimulations`: `teamPointsOutcome`, `roundConditional` (top 4 / top 12 counts by result of each open current-round match), `qfOpponentCounts`. The user didn't want a "top games that matter" card; a "last round: who needs what" card is planned for later. |
| `historyChart.js` | Browser code for the "How the Odds Changed" line chart (pick a measure, up to 3 highlighted teams, colours `#338ced` / `#e76624` / `#00a888` checked for colour-blindness on the dark surface). |
| `sortableTables.js` | Browser code that makes every report table sortable, including tables created later. |
| `history.js` / `history.json` | One odds snapshot per number of matches played. Rerunning with the same results replaces that entry. Committed. |
| `validateData.js` | Runs before `tournament.js` and `exportRatings.js`. Errors (unknown team names with suggestions, a team twice in a round, playing itself, invalid or half-filled scores) stop the run and give `data.js` line numbers. Repeat pairings are only warnings. |
| `exportRatings.js`, `backfillHistory.js` | Helper scripts (see Commands). |
| `test.js`, `tournament-old-backup.js`, `UCL_AGENT_SPEC.md` | Old or unrelated; not used by the app. |

## The model

- **Rating update:** `expected = 1/(1+10^((Rb−Ra)/400))`, `change = K × (actual − expected)`, `K = 60 × (1 + 0.4·ln(goal difference+1)) × (1 + 0.2·ln(total goals+1))`. Zero-sum.
- **Goal model:** each side's expected goals = (`AVERAGE_GOALS_PER_MATCH` 8.52 / 2) × `RATING_TO_GOALS_POWER`^(±gap/200), clamped to 0.5–10. Scores are drawn from a **negative binomial** (`goalProbs` in `simulation.js`) with size `GOAL_DISPERSION` = 6: variance = mean + mean²/6, about twice Poisson's. That value is the best fit to the 40 real results of 2025/26 and 2026/27 (log-likelihood of exact scores −191 against −202 for Poisson); `Infinity` gives Poisson back. `MAX_GOALS_FOR_SIMULATION` is 40 so the longer tail isn't cut off.
- **Draws:** only `DRAW_FACTOR` (0.25) of simulated draws stand. The rest become one-goal wins, like a golden goal: each side gets the extra goal in proportion to its expected goals. The same rule is applied exactly in `outcomeProbabilities`, so match odds and simulations agree. Real draws: 1 in 40 matches against about 3.7 expected without the factor. 0.25 is the best fit (about 2.8% draws between even teams), but with a single real draw the 95% range is very wide (0.02–1.0). It also applies to each knockout leg.
- `RATING_TO_GOALS_POWER = 1.36` was **fitted so the simulated win chance, counting a draw as half, matches the Elo formula** (within 0.5% for gaps of 0–400). The real results prefer 1.35–1.45 too. Refit it if `AVERAGE_GOALS_PER_MATCH`, `RATING_TO_GOALS_SCALE`, `GOAL_DISPERSION` or `DRAW_FACTOR` changes. It was 1.275 under Poisson, and 1.38 with the negative binomial but no draw factor.
- **Match odds:** the 1/X/2 odds and the scenario weights come from the same goal model (`outcomeProbabilities`). A "big" win means a margin of 3 or more.
- **Rating uncertainty:** each simulated run gives every team a rating of `rating + N(0, sd)`, where sd is 60 (or 100 if `guessedRating`) divided by √(1 + played/4).
- **Ratings stay fixed within a simulated run**: simulated matches don't update them.
- **Scenario search:** tries all 5^N result combinations for the current round's open matches. It's skipped when more than `SCENARIO_MAX_OPEN_MATCHES` (5) are open.
- **Draws:** league matches can end level for 1 point (the user confirmed); they're just rare. Revisit `DRAW_FACTOR` as more results come in.
- **Not backtested yet:** K, pulling ratings back toward the average, and the rating uncertainty. This season so far averages 12.7 goals a match against the model's 8.52 (only 6 matches).
- **Inconsistency:** the scenario search (`generateScenariosAllTeams`, `evaluateScenario`) updates ratings inside its simulated seasons, unlike `runSimulations`.

## How the 2026/27 starting ratings were set (user approved)

- **Every class moved up one grade.** Returning class: last season's final rating, pulled 25% back toward 1450.
- **Second teams** (`12G II`, `11D II`): halfway between the parent team's rating and 1250.
- **Split classes** (`9AGD`, `9V`, `9D` from last year's `8ALL`): halfway between 8ALL's rating and 1250. `10B` and `10GE` (from `9BGE`) inherited 9BGE's rating.
- **New teams** (`12DE`, `11V`, `8ALL`): `NEW_TEAM_RATING` 1250.
- **Pot nudge:** where the official pot disagreed with the rating, the rating moved 25% toward that pot's average (pot averages by rating: 1492.6 / 1340.3 / 1245.8).
- **11V** was raised by hand to a starting rating of **1400** after the user watched them (now about 1458 after a 14–7 win). The user prefers **changing starting ratings over adding bonuses on top**.

## Working conventions

- **Git:** the default branch is `main` (GitHub: `ViktorSlavchev/smg-cup-analytics`).
  - Work on a branch and open a pull request with `gh`. On Windows it's at `"/c/Program Files/GitHub CLI/gh.exe"`, not on the Git Bash PATH.
  - Commit, push or merge only when the user asks.
  - The user sometimes merges pull requests themselves, early. **Before pushing more commits to a branch, check the PR isn't already merged**: pull request #1 was merged after its first commit, and the rest needed pull request #2.
- **After changing results or the model:** rerun `node tournament.js > res.txt` so the committed report, `res.txt` and `history.json` stay current. Run `node exportRatings.js` if the ratings files should change too.
- **Line endings:** `core.autocrlf=true` produces endless "LF will be replaced by CRLF" warnings; ignore them. It once made a binary file (`a.out`, now removed) look permanently changed.
- **Editing files:** prefer the Edit tool for multi-line JS or HTML changes. Edits by inline Node, Python or bash scripts have broken `\n` escapes and `${…}` template literals several times. Always run `node --check` afterwards.
- **Answering the user:** they like short explanations with real numbers (tables of before/after odds), and to be asked before judgement calls.

## Open items / ideas

- **League draws do exist (1 point)**, the user confirmed. They think draws and close games are rare because the losing team goes all in and concedes more. In the 40 results, margins 0/1/2/3/4/5+ were 1/8/3/9/4/15, against 0.9/10.0/6.5/5.5/4.5/12.6 for the current model. Close games are rarer than modelled, mostly the two-goal ones, but that's not significant yet. The user chose to keep the model as is (December 2026). Recheck this table as results come in, and consider an "all-in" rule (close games pushed to wider margins) if the gap holds.
- Backtest K, pulling ratings back to the average, and the rating uncertainty. Score spread (negative binomial) and draw rate (`DRAW_FACTOR`) are done.
- Entering real knockout results isn't supported yet. Once the knockouts start, `data.js` needs a way to record them and the simulation must respect them.
- Possible small additions: most likely score on each match card; a "what 11B needs" section (the points-needed chart is pooled over all teams; a per-team version would account for goal difference and remaining opponents).
