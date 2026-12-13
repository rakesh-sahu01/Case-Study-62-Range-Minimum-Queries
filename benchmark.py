"""Reproducible benchmark for linear scan, sparse table, and segment tree.

Generates:
  - benchmark.csv
  - benchmark.svg
  - benchmark_metadata.txt
"""

import csv
import platform
import random
import statistics
import sys
import time
from pathlib import Path

from rmq import SegmentTree, SparseTable, linear_min

SIZES = [1000, 5000, 20000, 50000]
QUERY_COUNTS = [100, 1000, 5000]
REPEATS = 5
SEED = 6211


def median_ms(fn):
    """Run fn() REPEATS times and return the median duration in milliseconds."""
    samples = []
    for _ in range(REPEATS):
        start = time.perf_counter()
        fn()
        elapsed_ms = (time.perf_counter() - start) * 1000
        samples.append(elapsed_ms)
    return statistics.median(samples)


def run_benchmarks():
    rng = random.Random(SEED)
    rows = []

    for n in SIZES:
        base = [rng.randrange(1, 10001) for _ in range(n)]
        max_q = max(QUERY_COUNTS)
        ranges = [
            tuple(sorted((rng.randrange(n), rng.randrange(n))))
            for _ in range(max_q)
        ]

        t0 = time.perf_counter()
        st = SparseTable(base)
        sparse_build = (time.perf_counter() - t0) * 1000

        t0 = time.perf_counter()
        seg = SegmentTree(base)
        seg_build = (time.perf_counter() - t0) * 1000

        for q in QUERY_COUNTS:
            sample = ranges[:q]
            workloads = [
                ("Linear scan", 0.0, lambda s=sample: [linear_min(base, l, r) for l, r in s]),
                ("Sparse table", sparse_build, lambda s=sample: [st.query(l, r) for l, r in s]),
                ("Segment tree", seg_build, lambda s=sample: [seg.query(l, r) for l, r in s]),
            ]

            for name, build_time, fn in workloads:
                query_ms = median_ms(fn)
                rows.append({
                    "n": n,
                    "queries": q,
                    "approach": name,
                    "build_ms": round(build_time, 4),
                    "query_batch_ms": round(query_ms, 4),
                    "total_ms": round(build_time + query_ms, 4),
                    "repeats": REPEATS,
                })

        # Dynamic workload: 1,000 alternating point updates and range queries.
        updates = [(rng.randrange(n), rng.randrange(1, 10001)) for _ in range(1000)]
        seg_dyn = SegmentTree(base)

        def run_dynamic():
            for idx, (pos, val) in enumerate(updates):
                seg_dyn.update(pos, val)
                l, r = ranges[idx]
                seg_dyn.query(l, r)

        dynamic_ms = median_ms(run_dynamic)
        rows.append({
            "n": n,
            "queries": 1000,
            "approach": "Segment tree (update+query)",
            "build_ms": round(seg_build, 4),
            "query_batch_ms": round(dynamic_ms, 4),
            "total_ms": round(seg_build + dynamic_ms, 4),
            "repeats": REPEATS,
        })

    return rows


def write_csv(rows, path):
    fieldnames = list(rows[0].keys())
    with path.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def write_metadata(path):
    text = (
        f"Python: {sys.version.split()[0]}\n"
        f"Platform: {platform.platform()}\n"
        f"Processor: {platform.processor() or 'not reported by OS'}\n"
        f"Seed: {SEED}\n"
        f"Input sizes: {SIZES}\n"
        f"Query counts: {QUERY_COUNTS}\n"
        f"Repeats per measurement: {REPEATS}; statistic: median\n"
        "Clock: time.perf_counter; timings are local process wall-clock measurements.\n"
        "Workload values: seeded integer scores in [1, 10000] and seeded inclusive ranges.\n"
        "Dynamic workload: 1000 point updates, each followed by one range query.\n"
    )
    path.write_text(text)


def make_svg(rows, path):
    """Plot query batch time vs input size at q=5000 without external libraries."""
    chosen = [
        r for r in rows
        if r["queries"] == 5000 and r["approach"] != "Segment tree (update+query)"
    ]
    series = [
        ("Linear scan", "#C15A42"),
        ("Sparse table", "#217A78"),
        ("Segment tree", "#4166A8"),
    ]

    width, height = 900, 500
    left, right, top, bottom = 95, 35, 65, 95
    plot_w = width - left - right
    plot_h = height - top - bottom

    max_val = max(float(r["query_batch_ms"]) for r in chosen) * 1.08

    def x_pos(i):
        return left + i * plot_w / (len(SIZES) - 1)

    def y_pos(val):
        return top + plot_h - (val / max_val) * plot_h

    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="#ffffff"/>',
    ]

    # Horizontal grid lines and y-axis labels
    for step in range(6):
        yy = top + step * plot_h / 5
        val = max_val * (1 - step / 5)
        lines.append(f'<line x1="{left}" y1="{yy:.1f}" x2="{width - right}" y2="{yy:.1f}" stroke="#e2e8ed"/>')
        lines.append(
            f'<text x="{left - 12}" y="{yy + 4:.1f}" text-anchor="end" '
            f'font-family="Arial, sans-serif" font-size="13" fill="#43505c">{val:.0f}</text>'
        )

    # Data lines and markers
    for name, color in series:
        vals = [
            float(next(r["query_batch_ms"] for r in chosen if r["n"] == n and r["approach"] == name))
            for n in SIZES
        ]
        points = " ".join(f"{x_pos(i):.1f},{y_pos(v):.1f}" for i, v in enumerate(vals))
        lines.append(f'<polyline fill="none" stroke="{color}" stroke-width="3" points="{points}"/>')
        for i, v in enumerate(vals):
            lines.append(f'<circle cx="{x_pos(i):.1f}" cy="{y_pos(v):.1f}" r="5" fill="{color}"/>')

    # X-axis tick labels
    for i, n in enumerate(SIZES):
        lines.append(
            f'<text x="{x_pos(i):.1f}" y="{top + plot_h + 24}" text-anchor="middle" '
            f'font-family="Arial, sans-serif" font-size="13" fill="#43505c">{n:,}</text>'
        )

    # Title and axis labels
    lines.append(
        f'<text x="{width / 2}" y="32" text-anchor="middle" font-family="Arial, sans-serif" '
        f'font-size="19" font-weight="bold" fill="#17212b">Query batch time vs. number of road segments (5,000 queries)</text>'
    )
    lines.append(
        f'<text x="{width / 2}" y="{height - 16}" text-anchor="middle" font-family="Arial, sans-serif" '
        f'font-size="13" fill="#43505c">Input size n (road segments)</text>'
    )
    lines.append(
        f'<text transform="translate(24 {top + plot_h / 2}) rotate(-90)" text-anchor="middle" '
        f'font-family="Arial, sans-serif" font-size="13" fill="#43505c">Median query batch time (ms)</text>'
    )

    # Legend placed cleanly above the x-axis title, below tick labels
    legend_y = top + plot_h + 54
    for i, (name, color) in enumerate(series):
        xx = left + i * 210
        lines.append(f'<line x1="{xx}" y1="{legend_y}" x2="{xx + 26}" y2="{legend_y}" stroke="{color}" stroke-width="3"/>')
        lines.append(
            f'<text x="{xx + 34}" y="{legend_y + 4}" font-family="Arial, sans-serif" '
            f'font-size="13" fill="#26323d">{name}</text>'
        )

    lines.append("</svg>")
    path.write_text("\n".join(lines) + "\n")


def main():
    rows = run_benchmarks()
    out_dir = Path(__file__).parent
    write_csv(rows, out_dir / "benchmark.csv")
    make_svg(rows, out_dir / "benchmark.svg")
    write_metadata(out_dir / "benchmark_metadata.txt")
    print(f"Wrote {len(rows)} rows to benchmark.csv, benchmark.svg, and benchmark_metadata.txt")


if __name__ == "__main__":
    main()
