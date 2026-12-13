"""Correctness and edge-case tests for all three RMQ implementations.

Run with: python3 validate.py
"""

import random
from rmq import SegmentTree, SparseTable, linear_min


def expect_error(fn, expected_exc):
    try:
        fn()
    except expected_exc:
        return
    raise AssertionError(f"Expected {expected_exc.__name__}, but no error was raised")


def run_fixed_cases():
    cases = [
        ([7], [(0, 0)]),
        ([8, 3, 5, 3, 9], [(0, 4), (1, 3), (3, 3), (0, 1), (4, 4)]),
        ([-4, -2, -8, 0], [(0, 3), (1, 2)]),
        ([5, 5, 5, 5], [(0, 3), (1, 2)]),
    ]
    checked = 0
    for values, ranges in cases:
        st = SparseTable(values)
        seg = SegmentTree(values)
        for left, right in ranges:
            expected = min(values[left : right + 1])
            assert linear_min(values, left, right) == expected
            assert st.query(left, right) == expected
            assert seg.query(left, right) == expected
            checked += 1
    return checked


def run_boundary_checks():
    expect_error(lambda: SparseTable([]), ValueError)
    expect_error(lambda: SegmentTree([]), ValueError)
    expect_error(lambda: linear_min([1], 0, 1), IndexError)
    expect_error(lambda: SparseTable([1]).query(1, 1), IndexError)
    expect_error(lambda: SegmentTree([1]).update(1, 0), IndexError)
    expect_error(lambda: SegmentTree([1]).query(0, -1), IndexError)


def run_randomized_differential_tests():
    rng = random.Random(20261211)
    checked = 0

    for n in range(1, 65):
        values = [rng.randint(-1000, 1000) for _ in range(n)]
        st = SparseTable(values)
        seg = SegmentTree(values)

        for _ in range(120):
            if rng.random() < 0.25:
                idx = rng.randrange(n)
                new_val = rng.randint(-1000, 1000)
                values[idx] = new_val
                seg.update(idx, new_val)
                # SparseTable is static, so rebuild it after a point update.
                st = SparseTable(values)

            left, right = sorted((rng.randrange(n), rng.randrange(n)))
            expected = min(values[left : right + 1])
            assert linear_min(values, left, right) == expected
            assert st.query(left, right) == expected
            assert seg.query(left, right) == expected
            checked += 1

    return checked


def main():
    fixed_count = run_fixed_cases()
    run_boundary_checks()
    random_count = run_randomized_differential_tests()
    total = fixed_count + random_count
    print(f"PASS: {total} queries verified (fixed cases, boundary errors, and randomized updates)")


if __name__ == "__main__":
    main()
