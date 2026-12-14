# Perps walk-forward: does pre-date data predict copy results? — 2026-12-14

Folds: 2026-10-01, 2026-10-15, 2026-11-01, 2026-11-15, 2026-12-01; each looks 14 days ahead. Eligible = active in the 14 days before the date, ≥ 10 realizing orders, not a bot.
Target = forward copy proxy: the leader's own result inside the window (exact exchange PnL and fees, open positions marked at the window-end close, instruments already held at the start ignored), on copier capital (3× the leader's pre-date peak exposure). Copy costs are not in the proxy; the full sim below adds them.

## Which features predict? (Spearman IC with the forward proxy)

| Feature | 2026-10-01 | 2026-10-15 | 2026-11-01 | 2026-11-15 | 2026-12-01 | Mean | Same sign in all folds |
|---|---|---|---|---|---|---|---|
| tStat | 0.03 | 0.08 | 0.11 | 0.08 | -0.20 | **0.02** |  |
| netPnl | 0.02 | 0.03 | 0.12 | -0.01 | -0.27 | **-0.02** |  |
| pnl14 | 0.10 | 0.16 | 0.14 | 0.11 | -0.21 | **0.06** |  |
| roiPre | -0.02 | 0.01 | 0.10 | 0.02 | -0.23 | **-0.02** |  |
| winRate | 0.14 | 0.03 | 0.09 | 0.02 | -0.08 | **0.04** |  |
| profitFactorC | 0.07 | 0.07 | 0.06 | 0.08 | -0.19 | **0.02** |  |
| positiveDayShare | 0.23 | 0.12 | 0.13 | 0.06 | -0.03 | **0.11** |  |
| medianHoldMin | -0.12 | -0.17 | 0.05 | -0.05 | -0.21 | **-0.10** |  |
| makerShare | 0.08 | 0.00 | -0.02 | 0.09 | -0.11 | **0.01** |  |
| bestDayShare | 0.05 | -0.02 | -0.02 | -0.04 | -0.06 | **-0.02** |  |
| realizingOrders | -0.02 | -0.03 | -0.01 | 0.05 | 0.10 | **0.02** |  |
| activeDays | -0.13 | -0.08 | -0.02 | -0.03 | 0.07 | **-0.04** |  |
| maxDrawdownRel | -0.12 | -0.04 | -0.02 | -0.08 | 0.18 | **-0.02** |  |
| recoveryFactorC | 0.09 | 0.06 | 0.08 | 0.08 | -0.22 | **0.02** |  |
| thinShare | 0.05 | 0.01 | -0.07 | 0.11 | 0.06 | **0.03** |  |
| instruments | -0.10 | -0.06 | -0.09 | -0.05 | 0.10 | **-0.04** |  |
| liquidations | -0.14 | -0.01 | -0.00 | -0.22 | 0.05 | **-0.07** |  |
| *eligible wallets* | 174 | 157 | 215 | 306 | 455 | | |

## Selection rules: forward proxy of the top 10 (equal-weight average = what a copier of all 10 gets)

| Rule | 2026-10-01 | 2026-10-15 | 2026-11-01 | 2026-11-15 | 2026-12-01 | Average across folds |
|---|---|---|---|---|---|---|
| gate+tstat | +1.2% (2+/6 active of 10) | +9.8% (5+/9 active of 10) | -2.2% (2+/5 active of 10) | +3.4% (7+/7 active of 10) | +6.6% (3+/5 active of 10) | **+3.8%** |
| adaptive | +1.2% (2+/6 active of 10) | -8.3% (3+/6 active of 10) | +0.4% (1+/4 active of 10) | +13.3% (6+/6 active of 10) | +1.0% (1+/3 active of 10) | **+1.5%** |
| recent-pnl | +2.0% (3+/5 active of 10) | +8.4% (5+/7 active of 10) | +0.8% (5+/7 active of 10) | +5.4% (5+/9 active of 10) | +2.1% (2+/3 active of 10) | **+3.7%** |
| all | +2.7% (44+/96 active of 174) | +2.7% (58+/104 active of 157) | +8.0% (68+/131 active of 215) | +6.4% (123+/216 active of 306) | +19.3% (243+/320 active of 455) | **+7.8%** |

Cells: average forward proxy (wallets with a positive result / wallets that traded in the window / picks). Idle picks count as 0.

Adaptive features chosen per fold (from earlier folds only): 2026-10-01: (none → gate+tstat); 2026-10-15: +pnl14, +winRate, +profitFactorC, +positiveDayShare, −medianHoldMin, +makerShare, +bestDayShare, −activeDays, −maxDrawdownRel, +recoveryFactorC, +thinShare, −instruments, −liquidations; 2026-11-01: +tStat, +pnl14, +winRate, +profitFactorC, +positiveDayShare, −medianHoldMin, +makerShare, −activeDays, −maxDrawdownRel, +recoveryFactorC, −instruments, −liquidations; 2026-11-15: +tStat, +netPnl, +pnl14, +winRate, +profitFactorC, +positiveDayShare, −activeDays, −maxDrawdownRel, +recoveryFactorC, −instruments, −liquidations; 2026-12-01: +tStat, +pnl14, +winRate, +profitFactorC, +positiveDayShare, −activeDays, −maxDrawdownRel, +recoveryFactorC, −instruments, −liquidations.

## Full copy sim of the picks (30 s delay, depth slippage, skip adds costing > 15 bps, liquidation)

| Rule | 2026-10-01 | 2026-10-15 | 2026-11-01 | 2026-11-15 | 2026-12-01 | All folds |
|---|---|---|---|---|---|---|
| gate+tstat | 0.3% (1/10) | 9.6% (6/10) | -2.9% (2/10) | 0.6% (6/10) | 5.5% (2/10) | **mean 2.6%**, median 0.0%, 17/50 positive |
| adaptive | 0.3% (1/10) | -10.4% (2/10, 1 liq) | 0.7% (2/10) | 11.5% (5/10) | 2.1% (1/10) | **mean 0.9%**, median 0.0%, 11/50 positive |

Cells: average copier return over the window across the picks (positive / picks, liquidations). Last fold may be shorter than the horizon.
