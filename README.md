# Case Study No. 62 — Range Minimum Queries with Point Updates

An algorithmic investigation comparing **Linear Scan**, **Sparse Table**, and **Segment Tree** for road-quality score monitoring (`DSA-II`).

---

## Problem Summary
Given an array `A[0..n-1]` of integer road-segment scores, answer inclusive range minimum queries `query(L, R) = min(A[L..R])` and support point updates `update(i, x)`.

## Project Deliverables

| Deliverable | File | Description |
| :--- | :--- | :--- |
| **Algorithm Design Doc** | [ALGORITHM_DESIGN.md](ALGORITHM_DESIGN.md) | Problem spec, I/O contract, pseudocode, correctness proofs, and complexity analysis |
| **Source Code** | [rmq.py](rmq.py) | `linear_min`, `SparseTable`, and recursive `SegmentTree` implementations |
| **Validation Suite** | [validate.py](validate.py) | 7,690 differential, edge-case, and boundary-error checks ([validation_output.txt](validation_output.txt)) |
| **Benchmark Harness** | [benchmark.py](benchmark.py) | Reproducible timing runner (`SEED = 6211`, median of 5 runs) |
| **Benchmark Outputs** | [benchmark.csv](benchmark.csv), [benchmark.svg](benchmark.svg), [benchmark_metadata.txt](benchmark_metadata.txt) | Raw CSV timings, labelled scaling graph, and machine metadata |
| **Analytical Report** | [case_study_report.html](case_study_report.html) · [case_study_report.pdf](case_study_report.pdf) | 6-page formatted report covering design, experiments, scenario analysis, and limitations |
| **4-Slide Presentation** | [presentation.html](presentation.html) · [presentation.pdf](presentation.pdf) | 4-slide summary deck with hyperlinks to all deliverables |
| **Interactive Web Explorer** | [web_explainer/index.html](web_explainer/index.html) | Offline interactive demo with live road simulator, Sparse Table grid, Segment Tree visualizer, and benchmark charts |

---

## Measured Performance Highlights (`n = 50,000`, Seed `6211`)

| Workload | Linear Scan | Sparse Table | Segment Tree |
| :--- | :---: | :---: | :---: |
| **Build Time** | `0.00 ms` | `43.48 ms` | `13.96 ms` |
| **5,000 Static Queries (Query Only)** | `1,700.97 ms` | **`1.55 ms`** | `36.91 ms` |
| **Build + 5,000 Static Queries (Total)** | `1,700.97 ms` | **`45.03 ms`** | `50.87 ms` |
| **Build + 1,000 Update/Query Pairs** | — | Requires full `O(n log n)` rebuild | **`24.71 ms`** |

*Environment: Python 3.14.8 on macOS 26.6.2 (ARM64). Full measurements in [benchmark.csv](benchmark.csv).*

### Key Recommendation
- **Dynamic inspections + queries:** Use **Segment Tree** (`O(log n)` query and update, `O(n)` space).
- **Read-only static snapshots:** Use **Sparse Table** (`O(1)` query after `O(n log n)` build).
- **Tiny inputs / correctness baseline:** Use **Linear Scan** (`O(1)` build/space).

---

## How to Run Locally

```bash
# 1. Verify correctness (7,690 checks)
python3 validate.py

# 2. Reproduce benchmarks (writes benchmark.csv, benchmark.svg, benchmark_metadata.txt)
python3 benchmark.py

# 3. Launch local server to view report, 4-slide deck, and interactive web explorer
python3 -m http.server 8000
# Open http://localhost:8000/web_explainer/
```
