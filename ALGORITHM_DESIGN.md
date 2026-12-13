# Algorithm Design Document — Case Study No. 62

**Title:** Range Minimum Queries with Point Updates (Road-Quality Monitoring)  
**Course:** Data Structures and Algorithms II (DSA-II)

---

## 1. Problem Definition

A road corridor is modeled as `n` sequential road segments indexed `0` through `n - 1`, stored in an integer array `A[0..n-1]`. Each entry `A[i]` holds the latest condition score of segment `i`. The system must support two operations:

1. **Range Minimum Query `query(L, R)`**: Return the lowest condition score across the contiguous inclusive interval `[L, R]`:
   ```text
   query(L, R) = min { A[i] | L <= i <= R }
   ```
2. **Point Update `update(i, x)`**: Replace the score at segment `i` with a newly inspected value `x` (`A[i] <- x`).

---

## 2. Input/Output Specification, Assumptions & Success Criteria

### Input Specification
- `values`: Non-empty list/array of `n >= 1` comparable integers (positive, zero, or negative).
- `query(left, right)`: Two zero-based inclusive integer indices satisfying `0 <= left <= right < n`.
- `update(index, value)`: Zero-based index `0 <= index < n` and replacement integer `value`.

### Output Specification
- `query(left, right)` returns a single integer equal to the minimum score in `A[left..right]` (the score value only, not the segment index).
- Invalid empty construction raises `ValueError`; out-of-range query bounds or update indices raise `IndexError`.

### Assumptions & Constraints
- Road segments lie in a fixed 1D linear order during a run (no mid-run insertions/deletions of segments).
- Duplicate minimum scores are allowed and require no tie-breaking rule because only the score is returned.
- Empty or reversed ranges (`left > right`) are rejected immediately.

### Success Criteria
1. All three implementations match Python's built-in `min(values[left:right+1])` on fixed edge cases and randomized update/query workloads.
2. Boundary and error contracts (`ValueError`, `IndexError`) hold consistently.
3. Benchmarks run reproducibly with a fixed seed (`6211`) and identical datasets across all structures.

---

## 3. Pseudocode

### A. Linear Scan (`O(1)` build, `O(k)` query, `O(1)` update)
```text
function linear_min(A, L, R):
    validate A is non-empty and 0 <= L <= R < len(A)
    best <- A[L]
    for i from L + 1 to R:
        if A[i] < best:
            best <- A[i]
    return best
```

### B. Sparse Table (`O(n log n)` build/space, `O(1)` query, `O(n log n)` rebuild on update)
```text
function build_sparse_table(A):
    n <- len(A)
    logs[1] <- 0
    for len from 2 to n:
        logs[len] <- logs[len // 2] + 1

    table[0] <- copy(A)
    k <- 1
    while 2^k <= n:
        block_len <- 2^k
        half <- block_len // 2
        for i from 0 to n - block_len:
            table[k][i] <- min(table[k - 1][i], table[k - 1][i + half])
        k <- k + 1

function sparse_query(table, logs, L, R):
    k <- logs[R - L + 1]
    block_len <- 2^k
    return min(table[k][L], table[k][R - block_len + 1])
```

### C. Segment Tree (`O(n)` build/space, `O(log n)` query & update)
```text
function build_seg_tree(A, node, start, end):
    if start == end:
        tree[node] <- A[start]
        return
    mid <- (start + end) // 2
    build_seg_tree(A, 2 * node, start, mid)
    build_seg_tree(A, 2 * node + 1, mid + 1, end)
    tree[node] <- min(tree[2 * node], tree[2 * node + 1])

function seg_update(node, start, end, idx, val):
    if start == end:
        tree[node] <- val
        return
    mid <- (start + end) // 2
    if idx <= mid:
        seg_update(2 * node, start, mid, idx, val)
    else:
        seg_update(2 * node + 1, mid + 1, end, idx, val)
    tree[node] <- min(tree[2 * node], tree[2 * node + 1])

function seg_query(node, start, end, L, R):
    if R < start or end < L:            # disjoint
        return +inf
    if L <= start and end <= R:         # complete overlap
        return tree[node]
    mid <- (start + end) // 2           # partial overlap
    return min(
        seg_query(2 * node, start, mid, L, R),
        seg_query(2 * node + 1, mid + 1, end, L, R)
    )
```

---

## 4. Correctness Reasoning

- **Linear Scan:** Loop invariant — after processing index `j`, `best` holds `min(A[L..j])`. At termination (`j = R`), `best` equals `min(A[L..R])`.
- **Sparse Table:** For query length `m = R - L + 1`, choosing `k = floor(log2(m))` guarantees `2^k <= m < 2^(k+1)`. Thus `[L, L + 2^k - 1]` and `[R - 2^k + 1, R]` both lie inside `[L, R]` and cover every index in `[L, R]`. Any middle overlap is harmless because `min` is **idempotent** (`min(x, x) = x`).
- **Segment Tree:** Every node maintains the invariant `tree[node] = min(A[start..end])`. Disjoint branches return `+inf` (the identity element for `min`), complete overlaps return `tree[node]` directly, and partial overlaps combine both children. Point updates modify one leaf and recompute only its `O(log n)` ancestors on the path back to node `1`.

---

## 5. Theoretical Complexity vs. Workload Justification

| Approach | Build | Query | Point Update | Auxiliary Space | Best Workload Fit |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Linear Scan** | `O(1)` | `O(k)` | `O(1)` | `O(1)` | Tiny arrays, rare queries, baseline oracle |
| **Sparse Table** | `O(n log n)` | `O(1)` | `O(n log n)` rebuild | `O(n log n)` | Immutable snapshots with heavy read traffic |
| **Segment Tree** | `O(n)` | `O(log n)` | `O(log n)` | `O(n)` (`4n` array) | Dynamic scores with interleaved updates & queries |

**Justification:** Because the road-quality monitoring scenario involves inspection updates alongside interval queries, the **Segment Tree** provides the best balance of `O(log n)` updates, `O(log n)` queries, and `O(n)` space. When the dataset is completely static, the **Sparse Table** wins on pure query speed (`O(1)`).
