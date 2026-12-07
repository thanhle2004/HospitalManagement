# PA-Research: pre-arrival workload accounting

## 1. Research question

Does counting active assignments before physical check-in improve ETA-based routing? A = SYSTEM_WITH_PREARRIVAL (production workload semantics); B = SYSTEM_WITHOUT_PREARRIVAL. Delta is B minus A. Both assign immediately when a visit has READY work and no active assignment. Only ETA accounting differs.

## 2. System semantics

See [audit.md](audit.md) for source-level findings. Production counts WAITING and CHECKED_IN in waitingCount, plus IN_PROGRESS. The research adapter calls the unchanged production MinEstimatedWaitingTimeStrategy. ETA has no residual-service, capacity divisor, travel forecast or own-service term. Ordering is ETA, step display order, room sort order, step ID, room ID. All ten simulated rooms remain eligible. A busy room can receive more assignments; capacity is one simultaneous service, not an assignment limit.

Steps progress LOCKED → READY → ASSIGNED (represented internally by assignment WAITING) → CHECKED_IN → IN_PROGRESS → COMPLETED. QR issuance precedes physical arrival; successful consumption precedes queue entry. Pre-arrival assignments remain active in both policies. Physical FIFO uses check-in order. In-service patients are excluded from physical waiting counts and included once in ETA.

## 3. Experimental methodology

The unchanged benchmark generator supplies INDEPENDENT, SEQUENTIAL and PARTIAL workflows; HOMOGENEOUS and HETEROGENEOUS profiles; 100 visits per run arriving every 10 seconds; five services and two rooms per service. Homogeneous expected durations are 300 s; heterogeneous A–E durations are 300, 600, 420, 900, 240 s. Realized service times use the existing keyed uniform ±20% sampling rounded to seconds and are independent of assigned room.

Seeds 20261001–20261030 are paired across policies. S0=0 s; S1=U(30,60) s; S2=U(120,300) s; S3=U(300,900) s; S4 chooses S1/S2/S3 with fixed probabilities 1/3 each, then samples that interval. Delays are rounded to milliseconds and keyed by seed/patient/service, never room or route order. S4 probabilities were specified before execution. Travel and QR handling are represented by their combined assignment-to-successful-check-in delay; QR processing itself is instantaneous.

Simultaneous events use completion, check-in, arrival priority and stable insertion order, then routing by patient ID, then service starts. S0 check-in occurs synchronously after assignment and before another decision. This removes artificial transient pre-arrival exposure in the zero-delay control. Production concurrency does not impose this exact deterministic ordering.

The observation window is first arrival through last completion, with full drain and no warmup. Physical wait and READY-to-service are means across 500 completed steps per run; LOS is across 100 visits. P95 uses nearest rank ceil(0.95n). Throughput divides completions by the full window in hours; utilization divides service busy time by ten room-capacity windows. READY-to-service includes time spent doing other eligible steps, not just travel and queueing. Queue and pre-arrival means are time-weighted hospital-wide counts; maxima are post-routing snapshots before service starts. Workload imbalance is the time-weighted population SD across ten rooms of actual active count × room expected seconds, including pre-arrivals for measurement under both policies.

The paired total service work and total assignment delay are fixed. Consequently, Delta average LOS = 5 × Delta average physical wait in this five-step model; these are not independent corroborating endpoints. Throughput and utilization also share the same completion-window denominator and fixed paired busy time. Mean pre-arrival count differs only through the window length because total pre-arrival person-time is fixed. These relationships constrain interpretation of secondary metrics. Each cell has 30 independent seed replications. Statistics use sample SD and paired Student-t intervals (29 degrees of freedom), with no patient-level pseudoreplication. Percent difference is (meanB−meanA)/meanA. Win/tie/loss uses a 1e−9 tolerance; lower is favorable for times, higher for throughput. Utilization and other secondary-metric win counts are descriptive and do not establish clinical benefit. No multiplicity adjustment or equivalence margin was specified.

## 4. Correctness validation

Automated test execution: 115 passed, 0 failed; 11 suites passed. See test-results.json for exact assertions. Runtime invariants reject duplicate active assignments, inconsistent room accounting, invalid lifecycle transitions, time reversal and incomplete visits. Independent Python verification replayed 8,460,000 events across all 1,800 runs, reconstructed primary metrics, verified all 900 pairs and all scenario statistics, and checked 2,417 protected source/artifact hashes. The independent t critical value was numerically integrated rather than copied from the experiment. Twelve complete 100-patient runs (all three workflows, heterogeneous profile, S0 and S3, both policies, seed 20261001) were also rerun and matched every saved event, decision, record and metric exactly.

## 5. Results

Completed: **1,800 runs, 900 pairs, 180,000 visits and 900,000 services**. No incomplete visits, duplicate keys, missing pairs or failed invariants. Every S0 pair has exactly identical metrics. The following tables retain each workflow/profile/delay cell. Seconds are used for time metrics; utilization uses percentage points for Delta.

![Paired effects](paired-effects.png)

### Descriptive delay summary

Equal-weight means across the six workflow/profile cells (180 runs per policy/delay). These pooled summaries are descriptive; inferential comparisons remain stratified below.

| Delay | Physical wait A / B (s) | LOS A / B (s) | READY-to-service B−A (s) | Throughput A / B (visits/h) |
|---|---:|---:|---:|---:|
| S0 | 3451.99 / 3451.99 | 19244.35 / 19244.35 | 0.00 | 13.88 / 13.88 |
| S1 | 3438.80 / 3478.22 | 19403.25 / 19600.33 | 86.08 | 13.79 / 13.66 |
| S2 | 3390.74 / 3357.79 | 19987.01 / 19822.25 | 273.94 | 13.45 / 13.06 |
| S3 | 3239.68 / 3203.25 | 21179.13 / 20996.97 | 893.27 | 12.81 / 11.72 |
| S4 | 3347.69 / 3344.62 | 20131.27 / 20115.89 | 61.02 | 13.31 / 13.17 |

### Average physical wait (s)

| Workflow | Profile | Delay | A mean ± SD | B mean ± SD | B−A [95% CI] | % difference | B win / tie / A win |
|---|---|---|---:|---:|---:|---:|---:|
| INDEPENDENT | HOMOGENEOUS | S0 | 2284.31 ± 13.85 | 2284.31 ± 13.85 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HOMOGENEOUS | S1 | 2256.19 ± 12.49 | 2298.87 ± 14.56 | 42.68 [39.41, 45.96] | 1.89% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S2 | 2143.17 ± 14.92 | 2169.03 ± 23.27 | 25.85 [19.12, 32.58] | 1.21% | 2/0/28 |
| INDEPENDENT | HOMOGENEOUS | S3 | 1835.60 ± 21.06 | 1890.23 ± 46.33 | 54.62 [34.30, 74.95] | 2.98% | 6/0/24 |
| INDEPENDENT | HOMOGENEOUS | S4 | 2042.31 ± 23.12 | 2050.67 ± 27.55 | 8.37 [2.20, 14.54] | 0.41% | 10/0/20 |
| INDEPENDENT | HETEROGENEOUS | S0 | 5155.54 ± 50.37 | 5155.54 ± 50.37 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HETEROGENEOUS | S1 | 5122.16 ± 49.64 | 5183.33 ± 53.83 | 61.16 [50.15, 72.18] | 1.19% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S2 | 5013.61 ± 54.25 | 4986.71 ± 49.55 | -26.89 [-44.12, -9.67] | -0.54% | 22/0/8 |
| INDEPENDENT | HETEROGENEOUS | S3 | 4720.82 ± 50.04 | 4518.91 ± 67.86 | -201.91 [-231.13, -172.69] | -4.28% | 30/0/0 |
| INDEPENDENT | HETEROGENEOUS | S4 | 4915.44 ± 57.41 | 4914.61 ± 65.30 | -0.84 [-20.77, 19.09] | -0.02% | 14/0/16 |
| SEQUENTIAL | HOMOGENEOUS | S0 | 1502.26 ± 16.02 | 1502.26 ± 16.02 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HOMOGENEOUS | S1 | 1499.23 ± 16.62 | 1545.37 ± 15.46 | 46.14 [41.87, 50.41] | 3.08% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S2 | 1498.16 ± 16.97 | 1589.33 ± 23.18 | 91.17 [84.65, 97.69] | 6.09% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S3 | 1542.35 ± 25.84 | 1776.67 ± 25.77 | 234.32 [222.68, 245.96] | 15.19% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S4 | 1578.01 ± 28.66 | 1603.35 ± 25.20 | 25.34 [17.26, 33.42] | 1.61% | 3/0/27 |
| SEQUENTIAL | HETEROGENEOUS | S0 | 4333.65 ± 62.75 | 4333.65 ± 62.75 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HETEROGENEOUS | S1 | 4332.97 ± 64.47 | 4371.04 ± 62.44 | 38.07 [30.94, 45.20] | 0.88% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S2 | 4323.97 ± 64.63 | 4374.58 ± 64.91 | 50.60 [41.72, 59.49] | 1.17% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S3 | 4297.49 ± 74.82 | 4395.10 ± 68.01 | 97.61 [83.85, 111.37] | 2.27% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S4 | 4313.14 ± 79.25 | 4349.87 ± 87.95 | 36.73 [17.09, 56.38] | 0.85% | 10/0/20 |
| PARTIAL | HOMOGENEOUS | S0 | 2655.18 ± 27.84 | 2655.18 ± 27.84 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HOMOGENEOUS | S1 | 2658.24 ± 20.70 | 2672.85 ± 40.77 | 14.61 [0.46, 28.77] | 0.55% | 10/0/20 |
| PARTIAL | HOMOGENEOUS | S2 | 2663.56 ± 32.62 | 2391.82 ± 53.08 | -271.74 [-297.64, -245.84] | -10.20% | 30/0/0 |
| PARTIAL | HOMOGENEOUS | S3 | 2510.47 ± 34.66 | 2079.40 ± 126.64 | -431.07 [-485.03, -377.12] | -17.17% | 30/0/0 |
| PARTIAL | HOMOGENEOUS | S4 | 2579.10 ± 44.38 | 2503.78 ± 63.29 | -75.31 [-98.48, -52.15] | -2.92% | 27/0/3 |
| PARTIAL | HETEROGENEOUS | S0 | 4780.98 ± 61.53 | 4780.98 ± 61.53 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HETEROGENEOUS | S1 | 4764.03 ± 58.43 | 4797.86 ± 57.50 | 33.83 [19.85, 47.80] | 0.71% | 7/0/23 |
| PARTIAL | HETEROGENEOUS | S2 | 4701.97 ± 55.40 | 4635.26 ± 66.51 | -66.70 [-82.22, -51.18] | -1.42% | 29/0/1 |
| PARTIAL | HETEROGENEOUS | S3 | 4531.34 ± 57.44 | 4559.18 ± 75.27 | 27.84 [6.08, 49.59] | 0.61% | 10/0/20 |
| PARTIAL | HETEROGENEOUS | S4 | 4658.16 ± 53.70 | 4645.41 ± 62.84 | -12.75 [-24.29, -1.22] | -0.27% | 20/0/10 |

### P95 physical wait (s)

| Workflow | Profile | Delay | A mean ± SD | B mean ± SD | B−A [95% CI] | % difference | B win / tie / A win |
|---|---|---|---:|---:|---:|---:|---:|
| INDEPENDENT | HOMOGENEOUS | S0 | 2957.83 ± 24.48 | 2957.83 ± 24.48 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HOMOGENEOUS | S1 | 2919.43 ± 26.24 | 3058.48 ± 32.53 | 139.04 [124.33, 153.76] | 4.76% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S2 | 2773.25 ± 33.85 | 3668.10 ± 148.50 | 894.85 [839.38, 950.31] | 32.27% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S3 | 2453.19 ± 25.32 | 7581.80 ± 816.19 | 5128.61 [4827.27, 5429.96] | 209.06% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S4 | 2757.19 ± 35.36 | 3046.84 ± 91.98 | 289.65 [255.93, 323.37] | 10.51% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S0 | 16744.53 ± 606.74 | 16744.53 ± 606.74 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HETEROGENEOUS | S1 | 16660.00 ± 504.81 | 17111.50 ± 568.08 | 451.49 [250.04, 652.95] | 2.71% | 5/0/25 |
| INDEPENDENT | HETEROGENEOUS | S2 | 16722.03 ± 503.71 | 15697.22 ± 543.17 | -1024.81 [-1212.61, -837.01] | -6.13% | 30/0/0 |
| INDEPENDENT | HETEROGENEOUS | S3 | 16721.06 ± 437.21 | 13687.12 ± 974.95 | -3033.95 [-3436.56, -2631.34] | -18.14% | 30/0/0 |
| INDEPENDENT | HETEROGENEOUS | S4 | 16650.96 ± 561.53 | 16772.58 ± 701.28 | 121.62 [-131.60, 374.84] | 0.73% | 14/0/16 |
| SEQUENTIAL | HOMOGENEOUS | S0 | 10293.33 ± 173.91 | 10293.33 ± 173.91 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HOMOGENEOUS | S1 | 10284.26 ± 167.72 | 10301.82 ± 181.14 | 17.56 [-6.42, 41.54] | 0.17% | 10/0/20 |
| SEQUENTIAL | HOMOGENEOUS | S2 | 10273.17 ± 172.32 | 10307.11 ± 184.47 | 33.94 [-1.62, 69.50] | 0.33% | 11/0/19 |
| SEQUENTIAL | HOMOGENEOUS | S3 | 10128.51 ± 167.89 | 10659.18 ± 437.96 | 530.67 [371.77, 689.57] | 5.24% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S4 | 10110.52 ± 180.67 | 10118.53 ± 183.89 | 8.01 [-26.22, 42.24] | 0.08% | 15/0/15 |
| SEQUENTIAL | HETEROGENEOUS | S0 | 13287.17 ± 177.14 | 13287.17 ± 177.14 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HETEROGENEOUS | S1 | 13286.83 ± 165.01 | 13354.41 ± 177.65 | 67.58 [37.03, 98.12] | 0.51% | 5/0/25 |
| SEQUENTIAL | HETEROGENEOUS | S2 | 13275.16 ± 185.93 | 13245.88 ± 227.59 | -29.28 [-109.45, 50.89] | -0.22% | 20/0/10 |
| SEQUENTIAL | HETEROGENEOUS | S3 | 13194.02 ± 210.53 | 13487.21 ± 439.10 | 293.19 [151.17, 435.20] | 2.22% | 8/0/22 |
| SEQUENTIAL | HETEROGENEOUS | S4 | 13112.51 ± 201.29 | 13262.96 ± 276.72 | 150.45 [81.02, 219.89] | 1.15% | 6/0/24 |
| PARTIAL | HOMOGENEOUS | S0 | 6862.47 ± 95.18 | 6862.47 ± 95.18 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HOMOGENEOUS | S1 | 6810.56 ± 104.72 | 6849.52 ± 199.78 | 38.96 [-25.30, 103.21] | 0.57% | 15/0/15 |
| PARTIAL | HOMOGENEOUS | S2 | 6596.53 ± 92.28 | 6988.91 ± 796.81 | 392.38 [97.22, 687.53] | 5.95% | 13/0/17 |
| PARTIAL | HOMOGENEOUS | S3 | 5932.73 ± 77.41 | 8124.56 ± 791.52 | 2191.84 [1903.04, 2480.64] | 36.94% | 0/0/30 |
| PARTIAL | HOMOGENEOUS | S4 | 6330.22 ± 119.73 | 6565.36 ± 327.89 | 235.14 [105.70, 364.58] | 3.71% | 8/0/22 |
| PARTIAL | HETEROGENEOUS | S0 | 13461.67 ± 265.03 | 13461.67 ± 265.03 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HETEROGENEOUS | S1 | 13424.54 ± 236.63 | 13629.35 ± 318.04 | 204.81 [119.86, 289.76] | 1.53% | 6/0/24 |
| PARTIAL | HETEROGENEOUS | S2 | 13475.59 ± 257.06 | 14914.72 ± 631.56 | 1439.13 [1206.53, 1671.73] | 10.68% | 0/0/30 |
| PARTIAL | HETEROGENEOUS | S3 | 12785.56 ± 250.03 | 12497.13 ± 606.10 | -288.42 [-541.05, -35.80] | -2.26% | 20/0/10 |
| PARTIAL | HETEROGENEOUS | S4 | 13307.67 ± 289.55 | 13625.07 ± 684.40 | 317.40 [91.60, 543.20] | 2.39% | 9/0/21 |

### READY-to-service (s)

| Workflow | Profile | Delay | A mean ± SD | B mean ± SD | B−A [95% CI] | % difference | B win / tie / A win |
|---|---|---|---:|---:|---:|---:|---:|
| INDEPENDENT | HOMOGENEOUS | S0 | 6909.88 ± 46.65 | 6909.88 ± 46.65 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HOMOGENEOUS | S1 | 6958.77 ± 42.25 | 7128.32 ± 45.78 | 169.55 [154.62, 184.47] | 2.44% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S2 | 7122.37 ± 51.00 | 7819.69 ± 73.33 | 697.32 [673.83, 720.80] | 9.79% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S3 | 7441.54 ± 72.38 | 9585.21 ± 250.87 | 2143.67 [2054.48, 2232.85] | 28.81% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S4 | 7084.08 ± 75.49 | 7247.79 ± 60.77 | 163.71 [141.84, 185.58] | 2.31% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S0 | 11650.35 ± 79.41 | 11650.35 ± 79.41 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HETEROGENEOUS | S1 | 11671.51 ± 74.50 | 11841.17 ± 85.14 | 169.66 [146.23, 193.08] | 1.45% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S2 | 11828.79 ± 74.21 | 12564.42 ± 107.69 | 735.62 [703.52, 767.72] | 6.22% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S3 | 12164.27 ± 81.66 | 14338.58 ± 179.69 | 2174.31 [2108.19, 2240.44] | 17.87% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S4 | 11802.73 ± 84.59 | 11964.43 ± 101.15 | 161.70 [132.01, 191.39] | 1.37% | 1/0/29 |
| SEQUENTIAL | HOMOGENEOUS | S0 | 1502.26 ± 16.02 | 1502.26 ± 16.02 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HOMOGENEOUS | S1 | 1544.20 ± 16.65 | 1590.34 ± 15.55 | 46.14 [41.87, 50.41] | 2.99% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S2 | 1707.93 ± 17.58 | 1799.11 ± 23.13 | 91.17 [84.65, 97.69] | 5.34% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S3 | 2141.61 ± 25.98 | 2375.93 ± 27.37 | 234.32 [222.68, 245.96] | 10.94% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S4 | 1859.69 ± 30.97 | 1885.03 ± 27.34 | 25.34 [17.26, 33.42] | 1.36% | 3/0/27 |
| SEQUENTIAL | HETEROGENEOUS | S0 | 4333.65 ± 62.75 | 4333.65 ± 62.75 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HETEROGENEOUS | S1 | 4377.93 ± 64.57 | 4416.00 ± 62.47 | 38.07 [30.94, 45.20] | 0.87% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S2 | 4533.75 ± 65.08 | 4584.36 ± 65.43 | 50.60 [41.72, 59.49] | 1.12% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S3 | 4896.75 ± 77.08 | 4994.36 ± 70.55 | 97.61 [83.85, 111.37] | 1.99% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S4 | 4594.82 ± 80.95 | 4631.55 ± 88.66 | 36.73 [17.09, 56.38] | 0.80% | 10/0/20 |
| PARTIAL | HOMOGENEOUS | S0 | 3458.11 ± 34.04 | 3458.11 ± 34.04 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HOMOGENEOUS | S1 | 3514.58 ± 27.45 | 3548.54 ± 41.13 | 33.96 [19.47, 48.46] | 0.97% | 7/0/23 |
| PARTIAL | HOMOGENEOUS | S2 | 3734.53 ± 39.19 | 3626.49 ± 43.91 | -108.04 [-131.84, -84.24] | -2.89% | 28/0/2 |
| PARTIAL | HOMOGENEOUS | S3 | 4114.23 ± 46.74 | 4267.42 ± 93.56 | 153.19 [112.30, 194.08] | 3.72% | 3/0/27 |
| PARTIAL | HOMOGENEOUS | S4 | 3758.40 ± 53.39 | 3713.94 ± 60.12 | -44.46 [-65.06, -23.87] | -1.18% | 22/0/8 |
| PARTIAL | HETEROGENEOUS | S0 | 6309.11 ± 74.28 | 6309.11 ± 74.28 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HETEROGENEOUS | S1 | 6350.09 ± 71.75 | 6409.20 ± 70.03 | 59.11 [41.40, 76.83] | 0.93% | 3/0/27 |
| PARTIAL | HETEROGENEOUS | S2 | 6513.10 ± 70.81 | 6690.06 ± 81.71 | 176.96 [162.63, 191.28] | 2.72% | 0/0/30 |
| PARTIAL | HETEROGENEOUS | S3 | 6864.99 ± 80.98 | 7421.50 ± 104.85 | 556.51 [517.82, 595.19] | 8.11% | 0/0/30 |
| PARTIAL | HETEROGENEOUS | S4 | 6563.90 ± 75.78 | 6587.01 ± 83.38 | 23.11 [2.07, 44.16] | 0.35% | 10/0/20 |

### Average LOS (s)

| Workflow | Profile | Delay | A mean ± SD | B mean ± SD | B−A [95% CI] | % difference | B win / tie / A win |
|---|---|---|---:|---:|---:|---:|---:|
| INDEPENDENT | HOMOGENEOUS | S0 | 12924.43 ± 76.46 | 12924.43 ± 76.46 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HOMOGENEOUS | S1 | 13008.60 ± 69.67 | 13222.02 ± 79.30 | 213.42 [197.06, 229.78] | 1.64% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S2 | 13267.62 ± 80.58 | 13396.88 ± 118.29 | 129.26 [95.61, 162.91] | 0.97% | 2/0/28 |
| INDEPENDENT | HOMOGENEOUS | S3 | 13677.19 ± 103.17 | 13950.31 ± 245.68 | 273.12 [171.50, 374.74] | 2.00% | 6/0/24 |
| INDEPENDENT | HOMOGENEOUS | S4 | 13122.78 ± 113.88 | 13164.62 ± 116.75 | 41.84 [11.00, 72.69] | 0.32% | 10/0/20 |
| INDEPENDENT | HETEROGENEOUS | S0 | 28243.70 ± 262.98 | 28243.70 ± 262.98 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HETEROGENEOUS | S1 | 28301.60 ± 260.02 | 28607.42 ± 282.03 | 305.82 [250.75, 360.89] | 1.08% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S2 | 28582.90 ± 287.04 | 28448.43 ± 258.71 | -134.47 [-220.59, -48.36] | -0.47% | 22/0/8 |
| INDEPENDENT | HETEROGENEOUS | S3 | 29066.39 ± 271.99 | 28056.85 ± 355.19 | -1009.54 [-1155.63, -863.45] | -3.47% | 30/0/0 |
| INDEPENDENT | HETEROGENEOUS | S4 | 28451.59 ± 302.40 | 28447.40 ± 343.48 | -4.19 [-103.84, 95.46] | -0.01% | 14/0/16 |
| SEQUENTIAL | HOMOGENEOUS | S0 | 9014.15 ± 84.04 | 9014.15 ± 84.04 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HOMOGENEOUS | S1 | 9223.85 ± 87.82 | 9454.54 ± 81.41 | 230.70 [209.35, 252.04] | 2.50% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S2 | 10042.53 ± 91.76 | 10498.39 ± 120.80 | 455.86 [423.24, 488.47] | 4.54% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S3 | 12210.93 ± 133.63 | 13382.52 ± 139.36 | 1171.59 [1113.39, 1229.78] | 9.59% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S4 | 10801.29 ± 158.94 | 10928.00 ± 140.59 | 126.71 [86.32, 167.11] | 1.17% | 3/0/27 |
| SEQUENTIAL | HETEROGENEOUS | S0 | 24134.24 ± 323.86 | 24134.24 ± 323.86 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HETEROGENEOUS | S1 | 24355.62 ± 333.22 | 24545.98 ± 323.20 | 190.36 [154.70, 226.02] | 0.78% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S2 | 25134.73 ± 336.70 | 25387.75 ± 336.89 | 253.02 [208.58, 297.47] | 1.01% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S3 | 26949.74 ± 394.99 | 27437.79 ± 361.22 | 488.05 [419.24, 556.85] | 1.81% | 0/0/30 |
| SEQUENTIAL | HETEROGENEOUS | S4 | 25440.05 ± 414.51 | 25623.71 ± 454.21 | 183.65 [85.43, 281.88] | 0.72% | 10/0/20 |
| PARTIAL | HOMOGENEOUS | S0 | 14778.74 ± 143.27 | 14778.74 ± 143.27 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HOMOGENEOUS | S1 | 15018.87 ± 108.38 | 15091.93 ± 205.74 | 73.06 [2.28, 143.84] | 0.49% | 10/0/20 |
| PARTIAL | HOMOGENEOUS | S2 | 15869.55 ± 164.08 | 14510.85 ± 265.20 | -1358.71 [-1488.20, -1229.21] | -8.56% | 30/0/0 |
| PARTIAL | HOMOGENEOUS | S3 | 17051.54 ± 170.03 | 14896.18 ± 630.23 | -2155.36 [-2425.15, -1885.58] | -12.64% | 30/0/0 |
| PARTIAL | HOMOGENEOUS | S4 | 15806.73 ± 231.89 | 15430.17 ± 329.07 | -376.57 [-492.41, -260.73] | -2.38% | 27/0/3 |
| PARTIAL | HETEROGENEOUS | S0 | 26370.85 ± 319.94 | 26370.85 ± 319.94 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HETEROGENEOUS | S1 | 26510.96 ± 304.90 | 26680.10 ± 298.73 | 169.13 [99.26, 239.01] | 0.64% | 7/0/23 |
| PARTIAL | HETEROGENEOUS | S2 | 27024.70 ± 290.93 | 26691.19 ± 344.59 | -333.51 [-411.11, -255.91] | -1.23% | 29/0/1 |
| PARTIAL | HETEROGENEOUS | S3 | 28119.01 ± 304.68 | 28258.18 ± 399.13 | 139.18 [30.38, 247.97] | 0.49% | 10/0/20 |
| PARTIAL | HETEROGENEOUS | S4 | 27165.19 ± 287.24 | 27101.42 ± 330.80 | -63.77 [-121.43, -6.11] | -0.23% | 20/0/10 |

### Throughput (visits/h)

| Workflow | Profile | Delay | A mean ± SD | B mean ± SD | B−A [95% CI] | % difference | B win / tie / A win |
|---|---|---|---:|---:|---:|---:|---:|
| INDEPENDENT | HOMOGENEOUS | S0 | 23.34 ± 0.15 | 23.34 ± 0.15 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HOMOGENEOUS | S1 | 23.24 ± 0.20 | 22.94 ± 0.20 | -0.30 [-0.38, -0.22] | -1.29% | 2/0/28 |
| INDEPENDENT | HOMOGENEOUS | S2 | 23.01 ± 0.20 | 21.35 ± 0.25 | -1.66 [-1.77, -1.55] | -7.21% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S3 | 22.49 ± 0.23 | 17.90 ± 0.58 | -4.59 [-4.78, -4.41] | -20.42% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S4 | 23.07 ± 0.26 | 22.52 ± 0.28 | -0.55 [-0.70, -0.41] | -2.39% | 3/0/27 |
| INDEPENDENT | HETEROGENEOUS | S0 | 7.89 ± 0.10 | 7.89 ± 0.10 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HETEROGENEOUS | S1 | 7.89 ± 0.12 | 7.85 ± 0.11 | -0.04 [-0.07, -0.01] | -0.53% | 9/0/21 |
| INDEPENDENT | HETEROGENEOUS | S2 | 7.83 ± 0.11 | 7.67 ± 0.10 | -0.16 [-0.19, -0.13] | -2.00% | 1/0/29 |
| INDEPENDENT | HETEROGENEOUS | S3 | 7.78 ± 0.11 | 7.34 ± 0.08 | -0.44 [-0.48, -0.41] | -5.71% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S4 | 7.86 ± 0.11 | 7.80 ± 0.11 | -0.06 [-0.09, -0.03] | -0.75% | 5/0/25 |
| SEQUENTIAL | HOMOGENEOUS | S0 | 20.91 ± 0.18 | 20.91 ± 0.18 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HOMOGENEOUS | S1 | 20.65 ± 0.16 | 20.37 ± 0.18 | -0.28 [-0.32, -0.24] | -1.35% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S2 | 19.67 ± 0.17 | 18.36 ± 0.65 | -1.31 [-1.55, -1.08] | -6.68% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S3 | 17.54 ± 0.12 | 15.42 ± 0.56 | -2.12 [-2.34, -1.90] | -12.10% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S4 | 18.73 ± 0.19 | 18.37 ± 0.50 | -0.37 [-0.54, -0.19] | -1.97% | 2/0/28 |
| SEQUENTIAL | HETEROGENEOUS | S0 | 7.65 ± 0.10 | 7.65 ± 0.10 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HETEROGENEOUS | S1 | 7.61 ± 0.10 | 7.58 ± 0.10 | -0.03 [-0.05, -0.01] | -0.39% | 9/0/21 |
| SEQUENTIAL | HETEROGENEOUS | S2 | 7.49 ± 0.10 | 7.42 ± 0.11 | -0.07 [-0.10, -0.04] | -0.93% | 8/0/22 |
| SEQUENTIAL | HETEROGENEOUS | S3 | 7.21 ± 0.10 | 7.11 ± 0.10 | -0.10 [-0.13, -0.07] | -1.33% | 1/0/29 |
| SEQUENTIAL | HETEROGENEOUS | S4 | 7.43 ± 0.10 | 7.40 ± 0.11 | -0.03 [-0.07, 0.00] | -0.43% | 13/0/17 |
| PARTIAL | HOMOGENEOUS | S0 | 15.73 ± 0.15 | 15.73 ± 0.15 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HOMOGENEOUS | S1 | 15.62 ± 0.12 | 15.53 ± 0.18 | -0.09 [-0.16, -0.02] | -0.58% | 10/0/20 |
| PARTIAL | HOMOGENEOUS | S2 | 15.06 ± 0.13 | 15.96 ± 0.22 | 0.90 [0.79, 1.00] | 5.94% | 30/0/0 |
| PARTIAL | HOMOGENEOUS | S3 | 14.36 ± 0.16 | 15.33 ± 0.51 | 0.97 [0.76, 1.17] | 6.73% | 30/0/0 |
| PARTIAL | HOMOGENEOUS | S4 | 15.11 ± 0.19 | 15.32 ± 0.25 | 0.21 [0.12, 0.31] | 1.42% | 26/0/4 |
| PARTIAL | HETEROGENEOUS | S0 | 7.77 ± 0.08 | 7.77 ± 0.08 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HETEROGENEOUS | S1 | 7.74 ± 0.10 | 7.71 ± 0.10 | -0.03 [-0.06, -0.00] | -0.38% | 10/0/20 |
| PARTIAL | HETEROGENEOUS | S2 | 7.66 ± 0.09 | 7.58 ± 0.09 | -0.08 [-0.10, -0.06] | -1.03% | 1/0/29 |
| PARTIAL | HETEROGENEOUS | S3 | 7.50 ± 0.10 | 7.25 ± 0.11 | -0.25 [-0.28, -0.23] | -3.39% | 0/0/30 |
| PARTIAL | HETEROGENEOUS | S4 | 7.65 ± 0.10 | 7.60 ± 0.10 | -0.05 [-0.08, -0.02] | -0.64% | 9/0/21 |

### Room utilization (%)

| Workflow | Profile | Delay | A mean ± SD | B mean ± SD | B−A [95% CI] | % difference | B win / tie / A win |
|---|---|---|---:|---:|---:|---:|---:|
| INDEPENDENT | HOMOGENEOUS | S0 | 97.43 ± 0.63 | 97.43 ± 0.63 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HOMOGENEOUS | S1 | 97.03 ± 0.72 | 95.77 ± 0.80 | -1.25 [-1.58, -0.93] | -1.29% | 2/0/28 |
| INDEPENDENT | HOMOGENEOUS | S2 | 96.06 ± 0.73 | 89.13 ± 0.88 | -6.93 [-7.37, -6.49] | -7.21% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S3 | 93.89 ± 0.78 | 74.71 ± 2.25 | -19.18 [-19.98, -18.38] | -20.43% | 0/0/30 |
| INDEPENDENT | HOMOGENEOUS | S4 | 96.30 ± 0.88 | 94.00 ± 1.18 | -2.30 [-2.91, -1.70] | -2.39% | 3/0/27 |
| INDEPENDENT | HETEROGENEOUS | S0 | 54.02 ± 0.55 | 54.02 ± 0.55 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| INDEPENDENT | HETEROGENEOUS | S1 | 54.05 ± 0.59 | 53.77 ± 0.58 | -0.28 [-0.49, -0.08] | -0.53% | 9/0/21 |
| INDEPENDENT | HETEROGENEOUS | S2 | 53.63 ± 0.61 | 52.56 ± 0.51 | -1.07 [-1.27, -0.88] | -2.00% | 1/0/29 |
| INDEPENDENT | HETEROGENEOUS | S3 | 53.31 ± 0.58 | 50.27 ± 0.41 | -3.04 [-3.28, -2.81] | -5.71% | 0/0/30 |
| INDEPENDENT | HETEROGENEOUS | S4 | 53.85 ± 0.54 | 53.45 ± 0.54 | -0.40 [-0.60, -0.20] | -0.75% | 5/0/25 |
| SEQUENTIAL | HOMOGENEOUS | S0 | 87.28 ± 0.53 | 87.28 ± 0.53 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HOMOGENEOUS | S1 | 86.20 ± 0.58 | 85.04 ± 0.53 | -1.16 [-1.33, -0.99] | -1.35% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S2 | 82.12 ± 0.59 | 76.63 ± 2.57 | -5.49 [-6.49, -4.49] | -6.69% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S3 | 73.21 ± 0.43 | 64.35 ± 2.32 | -8.86 [-9.78, -7.94] | -12.10% | 0/0/30 |
| SEQUENTIAL | HOMOGENEOUS | S4 | 78.21 ± 0.66 | 76.67 ± 2.05 | -1.54 [-2.26, -0.81] | -1.97% | 2/0/28 |
| SEQUENTIAL | HETEROGENEOUS | S0 | 52.41 ± 0.47 | 52.41 ± 0.47 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| SEQUENTIAL | HETEROGENEOUS | S1 | 52.11 ± 0.54 | 51.91 ± 0.52 | -0.20 [-0.35, -0.06] | -0.39% | 9/0/21 |
| SEQUENTIAL | HETEROGENEOUS | S2 | 51.29 ± 0.49 | 50.81 ± 0.58 | -0.48 [-0.67, -0.29] | -0.93% | 8/0/22 |
| SEQUENTIAL | HETEROGENEOUS | S3 | 49.39 ± 0.56 | 48.73 ± 0.57 | -0.66 [-0.86, -0.46] | -1.33% | 1/0/29 |
| SEQUENTIAL | HETEROGENEOUS | S4 | 50.90 ± 0.54 | 50.68 ± 0.61 | -0.22 [-0.46, 0.02] | -0.43% | 13/0/17 |
| PARTIAL | HOMOGENEOUS | S0 | 65.68 ± 0.56 | 65.68 ± 0.56 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HOMOGENEOUS | S1 | 65.23 ± 0.43 | 64.85 ± 0.77 | -0.37 [-0.65, -0.10] | -0.57% | 10/0/20 |
| PARTIAL | HOMOGENEOUS | S2 | 62.88 ± 0.45 | 66.62 ± 1.05 | 3.74 [3.30, 4.18] | 5.95% | 30/0/0 |
| PARTIAL | HOMOGENEOUS | S3 | 59.95 ± 0.54 | 63.99 ± 2.25 | 4.04 [3.18, 4.90] | 6.74% | 30/0/0 |
| PARTIAL | HOMOGENEOUS | S4 | 63.08 ± 0.69 | 63.97 ± 1.01 | 0.90 [0.50, 1.30] | 1.42% | 26/0/4 |
| PARTIAL | HETEROGENEOUS | S0 | 53.23 ± 0.40 | 53.23 ± 0.40 | 0.00 [0.00, 0.00] | 0.00% | 0/30/0 |
| PARTIAL | HETEROGENEOUS | S1 | 53.02 ± 0.52 | 52.82 ± 0.48 | -0.20 [-0.41, -0.00] | -0.39% | 10/0/20 |
| PARTIAL | HETEROGENEOUS | S2 | 52.47 ± 0.40 | 51.93 ± 0.43 | -0.54 [-0.67, -0.42] | -1.03% | 1/0/29 |
| PARTIAL | HETEROGENEOUS | S3 | 51.38 ± 0.48 | 49.63 ± 0.60 | -1.74 [-1.93, -1.55] | -3.39% | 0/0/30 |
| PARTIAL | HETEROGENEOUS | S4 | 52.37 ± 0.51 | 52.04 ± 0.59 | -0.33 [-0.53, -0.14] | -0.64% | 9/0/21 |

## 6. Policy behavior

Two disagreement measures answer different questions. Same-state disagreement evaluates both selectors on the exact observed state at each decision along each policy trajectory (no hypothetical rollout). Matched patient/service room disagreement compares the two completed trajectories and includes accumulated policy effects; their decision times and order can differ. Neither rate is presented as a causal effect at matching decision indices. All per-room assignment and busy-time distributions are in raw-runs.json. The assignment gap is the absolute count difference between the two rooms of each service, averaged over services and seeds; it is a descriptive imbalance measure.

| Workflow | Profile | Delay | Matched room disagreement | Same-state pair disagreement A / B | Workload imbalance A / B (s) | Mean within-service assignment gap A / B |
|---|---|---|---:|---:|---:|---:|
| INDEPENDENT | HOMOGENEOUS | S0 | 0.0% | 0.0% / 0.0% | 184.4 / 184.4 | 0.8 / 0.8 |
| INDEPENDENT | HOMOGENEOUS | S1 | 49.9% | 43.3% / 37.1% | 185.7 / 278.2 | 0.9 / 1.1 |
| INDEPENDENT | HOMOGENEOUS | S2 | 49.9% | 65.6% / 58.3% | 185.2 / 610.0 | 1.0 / 1.5 |
| INDEPENDENT | HOMOGENEOUS | S3 | 49.8% | 68.9% / 67.7% | 188.0 / 1654.3 | 1.0 / 3.6 |
| INDEPENDENT | HOMOGENEOUS | S4 | 49.1% | 65.8% / 58.8% | 185.4 / 453.4 | 0.9 / 1.3 |
| INDEPENDENT | HETEROGENEOUS | S0 | 0.0% | 0.0% / 0.0% | 4105.1 / 4105.1 | 0.9 / 0.9 |
| INDEPENDENT | HETEROGENEOUS | S1 | 49.9% | 36.2% / 32.0% | 4099.8 / 4209.1 | 0.9 / 0.8 |
| INDEPENDENT | HETEROGENEOUS | S2 | 49.6% | 57.6% / 47.7% | 4098.5 / 4283.2 | 0.8 / 1.2 |
| INDEPENDENT | HETEROGENEOUS | S3 | 49.3% | 62.6% / 57.9% | 4145.1 / 4089.2 | 1.0 / 2.6 |
| INDEPENDENT | HETEROGENEOUS | S4 | 50.1% | 59.3% / 50.6% | 4118.4 / 4248.7 | 0.8 / 1.1 |
| SEQUENTIAL | HOMOGENEOUS | S0 | 0.0% | 0.0% / 0.0% | 2398.8 / 2398.8 | 2.7 / 2.7 |
| SEQUENTIAL | HOMOGENEOUS | S1 | 50.0% | 20.3% / 16.1% | 2377.9 / 2353.1 | 2.8 / 3.2 |
| SEQUENTIAL | HOMOGENEOUS | S2 | 50.3% | 45.6% / 30.8% | 2286.9 / 2345.9 | 2.6 / 6.3 |
| SEQUENTIAL | HOMOGENEOUS | S3 | 49.8% | 44.1% / 44.1% | 2093.2 / 2316.2 | 2.5 / 9.5 |
| SEQUENTIAL | HOMOGENEOUS | S4 | 50.0% | 40.1% / 35.8% | 2140.4 / 2178.9 | 2.9 / 5.1 |
| SEQUENTIAL | HETEROGENEOUS | S0 | 0.0% | 0.0% / 0.0% | 4232.2 / 4232.2 | 9.7 / 9.7 |
| SEQUENTIAL | HETEROGENEOUS | S1 | 47.8% | 16.0% / 13.2% | 4231.1 / 4245.0 | 8.9 / 13.6 |
| SEQUENTIAL | HETEROGENEOUS | S2 | 49.4% | 32.4% / 26.3% | 4238.9 / 4226.6 | 5.8 / 15.9 |
| SEQUENTIAL | HETEROGENEOUS | S3 | 49.1% | 42.0% / 40.7% | 4270.7 / 4275.0 | 5.7 / 13.3 |
| SEQUENTIAL | HETEROGENEOUS | S4 | 48.5% | 33.1% / 30.1% | 4241.1 / 4252.9 | 6.9 / 13.3 |
| PARTIAL | HOMOGENEOUS | S0 | 0.0% | 0.0% / 0.0% | 2200.7 / 2200.7 | 2.0 / 2.0 |
| PARTIAL | HOMOGENEOUS | S1 | 49.5% | 23.9% / 22.5% | 2212.9 / 2183.6 | 1.7 / 1.9 |
| PARTIAL | HOMOGENEOUS | S2 | 50.2% | 50.4% / 38.7% | 2194.9 / 2002.6 | 1.4 / 1.9 |
| PARTIAL | HOMOGENEOUS | S3 | 49.9% | 49.1% / 55.2% | 2094.8 / 1899.8 | 1.4 / 3.6 |
| PARTIAL | HOMOGENEOUS | S4 | 50.2% | 45.2% / 41.3% | 2085.9 / 2036.6 | 1.8 / 2.3 |
| PARTIAL | HETEROGENEOUS | S0 | 0.0% | 0.0% / 0.0% | 4205.6 / 4205.6 | 7.8 / 7.8 |
| PARTIAL | HETEROGENEOUS | S1 | 49.5% | 22.0% / 18.7% | 4182.5 / 4234.6 | 5.9 / 7.8 |
| PARTIAL | HETEROGENEOUS | S2 | 49.7% | 39.0% / 34.5% | 4227.4 / 4532.9 | 2.9 / 9.9 |
| PARTIAL | HETEROGENEOUS | S3 | 50.1% | 46.5% / 49.2% | 4119.8 / 4061.6 | 3.3 / 7.1 |
| PARTIAL | HETEROGENEOUS | S4 | 50.0% | 39.6% / 36.4% | 4194.9 / 4267.1 | 3.8 / 8.0 |

## 7. Interpretation

For Average physical wait (s), among 24 nonzero-delay cells, 16 unadjusted 95% intervals favor A, 7 favor B, and 1 include zero. Mean B−A ranges from -431.07 to 234.32 seconds. These are cell-specific evidence, not a claim of universal superiority.

For READY-to-service (s), among 24 nonzero-delay cells, 22 unadjusted 95% intervals favor A, 2 favor B, and 0 include zero. Mean B−A ranges from -108.04 to 2174.31 seconds. These are cell-specific evidence, not a claim of universal superiority.

For Average LOS (s), among 24 nonzero-delay cells, 16 unadjusted 95% intervals favor A, 7 favor B, and 1 include zero. Mean B−A ranges from -2155.36 to 1171.59 seconds. These are cell-specific evidence, not a claim of universal superiority.

Counting pre-arrivals can discourage sending additional patients to rooms with outstanding commitments. Excluding them can make those rooms appear empty and concentrate assignments before arrivals materialize. Conversely, outstanding commitments are not physically waiting: counting them can avoid a currently idle room, especially with long travel. The disagreement and workload summaries are descriptive evidence of these mechanisms; this experiment does not separately identify their causal contribution. Physical waiting alone cannot establish improved visit experience; READY-to-service and LOS include pre-check-in effects.

## 8. Limitations

This is a finite, high-load synthetic batch, not calibrated hospital demand. There are no no-shows, cancellations, optional skips, scanner outages, doctor breaks, manual queue overrides, appointment priorities or travel distances. The repository default QR lifetime is 1,800 s, exceeding the maximum 900 s configured delay. Every issued QR is valid at successful check-in under that default; custom shorter expiry/refresh configurations are outside this model. All patients complete all five services. Delays do not depend on selected room, congestion, mobility or previous location. Service times are keyed exogenous draws, not learned or correlated clinical distributions. Production permits a doctor to select a checked-in patient; the simulator assumes automatic, work-conserving FIFO. Existing benchmark behavior is not a production event-order oracle.

The production selector is reused, but repositories, transactions, live room eligibility and database concurrency are not executed. Thus A preserves the audited routing objective and workload semantics under the documented synthetic availability/lifecycle assumptions; it is not a full production emulator. CIs are unadjusted across many cells. No formal practical-equivalence test was prespecified. An interval containing zero does not prove equivalence.

## 9. Conclusion

S0 establishes exact equality within this simulator. For nonzero delays, use the cell-specific means, paired intervals and practical magnitudes above: neither an overall mean nor a single waiting metric establishes a universally superior policy. Production routing remains unchanged.

For LOS, A has a lower mean in 16/24 nonzero-delay cells and B in 8/24. Unadjusted paired intervals exclude zero in favor of A in 16 cells and B in 7 cells. Practical magnitudes and other outcomes must be considered alongside these counts.

Largest mean B−A LOS difference: SEQUENTIAL/HOMOGENEOUS/S3: A=12210.93 s, B=13382.52 s, Delta=1171.59 s (9.59% relative to A), 95% CI [1113.39, 1229.78] s.

Smallest mean B−A LOS difference: PARTIAL/HOMOGENEOUS/S3: A=17051.54 s, B=14896.18 s, Delta=-2155.36 s (-12.64% relative to A), 95% CI [-2425.15, -1885.58] s.

The policies are exactly equivalent for S0 in this experiment. Any nonzero-delay cell with a confidence interval spanning zero is inconclusive, not demonstrated equivalent. These conclusions apply to the specified workflows, processing profiles and synthetic workload; they do not justify changing production routing automatically.

LOS interval direction by scenario (A/B means the unadjusted 95% paired interval favors that policy; uncertain means it includes zero):

| Workflow | Profile | S1 | S2 | S3 | S4 |
|---|---|---|---|---|---|
| INDEPENDENT | HOMOGENEOUS | A | A | A | A |
| INDEPENDENT | HETEROGENEOUS | A | B | B | uncertain |
| SEQUENTIAL | HOMOGENEOUS | A | A | A | A |
| SEQUENTIAL | HETEROGENEOUS | A | A | A | A |
| PARTIAL | HOMOGENEOUS | A | B | B | B |
| PARTIAL | HETEROGENEOUS | A | B | A | B |

A is favored for LOS in all short-delay cells and all sequential-workflow cells here. B has favorable LOS evidence for partial/homogeneous S2–S4, independent/heterogeneous S2–S3, and partial/heterogeneous S2 and S4. Independent/heterogeneous S4 is inconclusive. These findings are conditional on this experiment and the unadjusted intervals.

READY-to-service favors A in 22/24 nonzero-delay cells; B is favored only for partial/homogeneous S2 and S4. In particular, partial/homogeneous S3 gives B a shorter LOS but A a shorter average READY-to-service time. This reflects different ordering of parallel eligible steps: time spent performing another step is included in READY-to-service. Those outcomes should not be collapsed into a single waiting metric.

## Reproduction and files

Use both test commands in the module README, including the workspace cache option and local loopback access for API tests. From Backend, run `node -r ts-node/register src/modules/simulation/prearrival-research/experiment.ts <fresh-output-directory>`. The experiment refuses to overwrite completed raw results. Run the Python verifier with the output directory argument after copying protected-before.json, test-results.json and lifecycle-tests.json to that directory (run both test commands in the module README). See reproducibility.json for runtime, Git state and source hashes. Initial test attempts hit temporary-cache permissions and loopback restrictions before the final successful rerun; both failure records are retained. Backend TypeScript checking also passed.

New implementation files: simulator.ts, simulator.spec.ts, experiment.ts, verify_report.py and README.md in Backend/src/modules/simulation/prearrival-research. New results are entirely under docs/benchmark-results/prearrival-research-v1: config, full compressed inputs and event traces, raw JSON/CSV, paired differences, aggregates, policy behavior, test records, hash baseline, independent verification, chart, audit and this report. No pre-existing file was edited by this experiment. The existing AI dashboard was left untouched to preserve its in-progress research views.
