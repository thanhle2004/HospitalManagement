# Lifecycle bridge and narrow RR result — exploratory context

This appendix extracts already-calculated rows from the frozen exploratory comparison CSV. It adds no hypothesis, p-value adjustment, subgroup selection or new experiment. All values are RR minus SYSTEM; negative duration changes favor RR. Ordinary 95% intervals below are marginal, not simultaneous or confirmatory. Each row has ten paired development seeds.

| Arm | Arrival (s) | Delay | Mean wait Δ (s) | Paired SD | 95% CI | P95 wait Δ (s) | P95 patient LOS Δ (s) |
|---|---:|---|---:|---:|---|---:|---:|
| A_FIFO | 10 | S0 | -42.719 | 9.166 | [-49.276, -36.163] | 4.300 | -238.700 |
| A_FIFO | 150 | S0 | -58.735 | 9.710 | [-65.681, -51.789] | -25.700 | -363.300 |
| A_FIFO | 450 | S0 | 0.000 | 0.000 | [0.000, 0.000] | 0.000 | 0.000 |
| A_FIFO | 600 | S0 | 0.000 | 0.000 | [0.000, 0.000] | 0.000 | 0.000 |
| A_READY | 10 | S0 | -42.719 | 9.166 | [-49.276, -36.163] | 4.300 | -238.700 |
| A_READY | 150 | S0 | -58.735 | 9.710 | [-65.681, -51.789] | -25.700 | -363.300 |
| A_READY | 450 | S0 | 0.000 | 0.000 | [0.000, 0.000] | 0.000 | 0.000 |
| A_READY | 600 | S0 | 0.000 | 0.000 | [0.000, 0.000] | 0.000 | 0.000 |
| B_PREARRIVAL | 10 | S0 | -42.719 | 9.166 | [-49.276, -36.163] | 4.300 | -238.700 |
| B_PREARRIVAL | 10 | S1 | -41.438 | 7.096 | [-46.514, -36.362] | -8.049 | -217.173 |
| B_PREARRIVAL | 10 | S3 | -8.083 | 11.049 | [-15.987, -0.179] | -6.240 | 1.291 |
| B_PREARRIVAL | 150 | S0 | -58.735 | 9.710 | [-65.681, -51.789] | -25.700 | -363.300 |
| B_PREARRIVAL | 150 | S1 | -57.193 | 13.011 | [-66.500, -47.885] | -46.660 | -352.576 |
| B_PREARRIVAL | 150 | S3 | -8.950 | 11.685 | [-17.309, -0.591] | -6.774 | -106.152 |
| B_PREARRIVAL | 450 | S0 | 0.000 | 0.000 | [0.000, 0.000] | 0.000 | 0.000 |
| B_PREARRIVAL | 450 | S1 | 0.000 | 0.000 | [0.000, 0.000] | 0.000 | 0.000 |
| B_PREARRIVAL | 450 | S3 | -6.340 | 1.929 | [-7.720, -4.960] | -93.955 | -41.107 |
| B_PREARRIVAL | 600 | S0 | 0.000 | 0.000 | [0.000, 0.000] | 0.000 | 0.000 |
| B_PREARRIVAL | 600 | S1 | 0.000 | 0.000 | [0.000, 0.000] | 0.000 | 0.000 |
| B_PREARRIVAL | 600 | S3 | -2.588 | 1.271 | [-3.497, -1.679] | 0.000 | -24.483 |

H2 averages only the eight B positive-delay rows (S1/S3), within seed before inference. Its SYSTEM-minus-RR mean of 15.574s is not a claim of improvement in every row or every tail metric. A_READY versus A_FIFO also changes completion-tie serialization, so their difference cannot be labeled a pure QR effect. B versus A_FIFO identifies modeled delay/lifecycle differences inside the matched harness; B versus C isolates commitment accounting.

The historical 46.019s finding used different exposed seeds and a 10-second immediate-enqueue design. It must not be directly paired with these development outcomes or interpreted as a causal 46.019−15.574s accounting effect. Different arrival and delay weighting also changes the estimand.

RR failed the broad 72-cell nomination screen: mean wait +3.192%, P95 physical wait +23.833%, mean LOS +2.141%, and 151/365 point safety constraints failed. This narrow primary mean benefit therefore provides no qualified candidate under the approved rule. No Conditional RR/SYSTEM policy was tested, so this study does not establish that every possible conditional policy is infeasible. Holdout remains NO-GO under this protocol.
