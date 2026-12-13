"""Range Minimum Query (RMQ) implementations for road-quality monitoring.

All range queries take zero-based, inclusive endpoints [left, right].
"""

from __future__ import annotations


def _validate_nonempty(values):
    if not values:
        raise ValueError("values must contain at least one score")


def _validate_range(n, left, right):
    if not (0 <= left <= right < n):
        raise IndexError(f"invalid inclusive range [{left}, {right}] for length {n}")


def linear_min(values, left, right):
    """Return the minimum in values[left..right] by scanning left to right."""
    _validate_nonempty(values)
    _validate_range(len(values), left, right)

    best = values[left]
    for i in range(left + 1, right + 1):
        if values[i] < best:
            best = values[i]
    return best


class SparseTable:
    """Static RMQ structure with O(n log n) build/space and O(1) queries."""

    def __init__(self, values):
        _validate_nonempty(values)
        self.n = len(values)

        # Precompute floor(log2(length)) for every length 1..n.
        self.logs = [0] * (self.n + 1)
        for length in range(2, self.n + 1):
            self.logs[length] = self.logs[length // 2] + 1

        # table[k][i] stores the minimum of 2^k elements starting at index i.
        self.table = [list(values)]
        k = 1
        while (2 ** k) <= self.n:
            block_len = 2 ** k
            half_len = block_len // 2
            prev_row = self.table[k - 1]
            row = [
                min(prev_row[i], prev_row[i + half_len])
                for i in range(self.n - block_len + 1)
            ]
            self.table.append(row)
            k += 1

    def query(self, left, right):
        _validate_range(self.n, left, right)
        length = right - left + 1
        k = self.logs[length]
        block_len = 2 ** k
        # Two blocks of length 2^k from the left and right ends cover [left, right].
        # Overlap in the middle is fine because min(x, x) == x.
        return min(self.table[k][left], self.table[k][right - block_len + 1])


class SegmentTree:
    """Recursive segment tree supporting point updates and RMQ in O(log n)."""

    def __init__(self, values):
        _validate_nonempty(values)
        self.n = len(values)
        # 4 * n is the standard safe size for a 1-indexed binary segment tree.
        self.tree = [float("inf")] * (4 * self.n)
        self._build(values, node=1, start=0, end=self.n - 1)

    def _build(self, values, node, start, end):
        if start == end:
            self.tree[node] = values[start]
            return
        mid = (start + end) // 2
        self._build(values, 2 * node, start, mid)
        self._build(values, 2 * node + 1, mid + 1, end)
        self.tree[node] = min(self.tree[2 * node], self.tree[2 * node + 1])

    def update(self, index, value):
        if not 0 <= index < self.n:
            raise IndexError(f"invalid index {index} for length {self.n}")
        self._update(node=1, start=0, end=self.n - 1, index=index, value=value)

    def _update(self, node, start, end, index, value):
        if start == end:
            self.tree[node] = value
            return
        mid = (start + end) // 2
        if index <= mid:
            self._update(2 * node, start, mid, index, value)
        else:
            self._update(2 * node + 1, mid + 1, end, index, value)
        self.tree[node] = min(self.tree[2 * node], self.tree[2 * node + 1])

    def query(self, left, right):
        _validate_range(self.n, left, right)
        return self._query(node=1, start=0, end=self.n - 1, left=left, right=right)

    def _query(self, node, start, end, left, right):
        # Case 1: node range [start, end] is completely outside [left, right]
        if right < start or end < left:
            return float("inf")
        # Case 2: node range [start, end] is completely inside [left, right]
        if left <= start and end <= right:
            return self.tree[node]
        # Case 3: partial overlap -> split in half and ask both children
        mid = (start + end) // 2
        left_min = self._query(2 * node, start, mid, left, right)
        right_min = self._query(2 * node + 1, mid + 1, end, left, right)
        return min(left_min, right_min)
