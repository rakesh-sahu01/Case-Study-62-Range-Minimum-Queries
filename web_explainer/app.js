/* Interactive RMQ Explainer & Benchmark Viewer (100% offline, zero external libs) */

const BENCHMARK_DATA = [
  { n: 1000,  linearQ5k: 35.257,    stBuild: 0.649,   stQ5k: 1.531,  stTotal: 2.1801,  segBuild: 0.2764,  segQ5k: 21.5475, segTotal: 21.8239, segDynOps: 6.5466,  segDynTotal: 6.823 },
  { n: 5000,  linearQ5k: 174.338,   stBuild: 3.6855,  stQ5k: 1.4881, stTotal: 5.1736,  segBuild: 1.3961,  segQ5k: 28.0832, segTotal: 29.4793, segDynOps: 8.261,   segDynTotal: 9.6572 },
  { n: 20000, linearQ5k: 689.3807,  stBuild: 16.3724, stQ5k: 1.5252, stTotal: 17.8976, segBuild: 5.5752,  segQ5k: 33.0366, segTotal: 38.6118, segDynOps: 9.728,   segDynTotal: 15.3032 },
  { n: 50000, linearQ5k: 1700.9677, stBuild: 43.4769, stQ5k: 1.5518, stTotal: 45.0287, segBuild: 13.9563, segQ5k: 36.9105, segTotal: 50.8668, segDynOps: 10.7552, segDynTotal: 24.7115 }
];

const state = {
  values: [8, 3, 5, 3, 9, 6, 2, 7],
  lastQuery: { left: 1, right: 4 },
  lastUpdate: null,
  lastAction: "query"
};

/* ---------- Core Data Structures (mirroring rmq.py) ---------- */

function buildSparseTable(values) {
  const n = values.length;
  const logs = new Array(n + 1).fill(0);
  for (let i = 2; i <= n; i++) {
    logs[i] = logs[Math.floor(i / 2)] + 1;
  }
  const table = [values.slice()];
  let k = 1;
  while (2 ** k <= n) {
    const blockLen = 2 ** k;
    const halfLen = blockLen / 2;
    const prev = table[k - 1];
    const row = [];
    for (let i = 0; i <= n - blockLen; i++) {
      row.push(Math.min(prev[i], prev[i + halfLen]));
    }
    table.push(row);
    k++;
  }
  return { n, logs, table };
}

function buildSegmentTree(values) {
  const n = values.length;
  const tree = new Array(4 * n).fill(Infinity);
  const ranges = {};

  function build(node, start, end) {
    ranges[node] = [start, end];
    if (start === end) {
      tree[node] = values[start];
      return;
    }
    const mid = Math.floor((start + end) / 2);
    build(2 * node, start, mid);
    build(2 * node + 1, mid + 1, end);
    tree[node] = Math.min(tree[2 * node], tree[2 * node + 1]);
  }

  build(1, 0, n - 1);
  return { n, tree, ranges };
}

function traceSegmentQuery(seg, left, right) {
  const nodeState = {};

  function query(node, start, end) {
    if (right < start || end < left) {
      nodeState[node] = "outside";
      return Infinity;
    }
    if (left <= start && end <= right) {
      nodeState[node] = "inside";
      return seg.tree[node];
    }
    nodeState[node] = "partial";
    const mid = Math.floor((start + end) / 2);
    const lMin = query(2 * node, start, mid);
    const rMin = query(2 * node + 1, mid + 1, end);
    return Math.min(lMin, rMin);
  }

  const answer = query(1, 0, seg.n - 1);
  return { answer, nodeState };
}

function traceSegmentUpdatePath(n, index) {
  const path = new Set();
  function walk(node, start, end) {
    path.add(node);
    if (start === end) return;
    const mid = Math.floor((start + end) / 2);
    if (index <= mid) walk(2 * node, start, mid);
    else walk(2 * node + 1, mid + 1, end);
  }
  walk(1, 0, n - 1);
  return path;
}

/* ---------- Road Strip & Input Sync ---------- */

function clampInputs() {
  const n = state.values.length;
  const qL = document.getElementById("q-left");
  const qR = document.getElementById("q-right");
  const uI = document.getElementById("u-index");

  qL.max = n - 1;
  qR.max = n - 1;
  uI.max = n - 1;

  if (state.lastQuery) {
    state.lastQuery.left = Math.min(state.lastQuery.left, n - 1);
    state.lastQuery.right = Math.min(state.lastQuery.right, n - 1);
    if (state.lastQuery.left > state.lastQuery.right) {
      state.lastQuery.left = 0;
      state.lastQuery.right = n - 1;
    }
    qL.value = state.lastQuery.left;
    qR.value = state.lastQuery.right;
  }
  if (Number(uI.value) >= n) {
    uI.value = Math.floor(n / 2);
  }
}

function renderRoadStrip() {
  const strip = document.getElementById("road-strip");
  strip.innerHTML = "";

  let minVal = Infinity;
  if (state.lastQuery) {
    for (let i = state.lastQuery.left; i <= state.lastQuery.right; i++) {
      minVal = Math.min(minVal, state.values[i]);
    }
  }

  state.values.forEach((val, idx) => {
    const seg = document.createElement("div");
    seg.className = "road-seg";
    const inRange = state.lastQuery && idx >= state.lastQuery.left && idx <= state.lastQuery.right;
    const isMin = inRange && val === minVal;
    const isUpdated = state.lastAction === "update" && state.lastUpdate && state.lastUpdate.index === idx;

    if (inRange) seg.classList.add("in-range");
    if (isMin) seg.classList.add("is-min");
    if (isUpdated) seg.classList.add("is-updated");

    let tagText = "";
    if (isMin) tagText = "MIN";
    else if (isUpdated) tagText = "UPDATED";

    seg.innerHTML = `
      <div class="seg-idx">Seg ${idx}</div>
      <div class="seg-val">${val}</div>
      <div class="seg-tag">${tagText}</div>
    `;

    seg.title = `Click to select index ${idx} for update`;
    seg.addEventListener("click", () => {
      document.getElementById("u-index").value = idx;
      document.getElementById("u-value").value = val;
      document.getElementById("u-value").focus();
    });
    strip.appendChild(seg);
  });
}

/* ---------- Render All 3 Algorithm Explainers ---------- */

function renderLinearTrace(left, right) {
  const box = document.getElementById("linear-trace");
  let best = state.values[left];
  const steps = [];
  for (let i = left; i <= right; i++) {
    const v = state.values[i];
    if (v < best) best = v;
    steps.push({ idx: i, val: v, best });
  }
  const chips = steps
    .map(
      (s, k) =>
        `<span class="step-chip ${s.val === best ? "win" : ""}">i=${s.idx}: A[${s.idx}]=${s.val} → best=${s.best}</span>`
    )
    .join("");
  box.innerHTML = `
    <div><strong>Query [${left}, ${right}]:</strong> Total <strong>${right - left + 1}</strong> elements scanned sequentially. Answer = <strong>${best}</strong>.</div>
    <div class="step-badges">${chips}</div>
  `;
}

function renderSparseTableViz(left, right) {
  const st = buildSparseTable(state.values);
  const len = right - left + 1;
  const k = st.logs[len];
  const blockLen = 2 ** k;
  const rightStart = right - blockLen + 1;

  const v1 = st.table[k][left];
  const v2 = st.table[k][rightStart];
  const ans = Math.min(v1, v2);

  const explain = document.getElementById("sparse-explain");
  const rebuildNote =
    state.lastAction === "update" && state.lastUpdate
      ? `<div style="margin-top:6px; color:#822215;"><strong>Update Impact:</strong> Updating segment ${state.lastUpdate.index} invalidated precomputed intervals, requiring a full <code>O(n log n)</code> rebuild of the Sparse Table.</div>`
      : "";

  explain.innerHTML = `
    <div>
      <strong>Query [${left}, ${right}] (length = ${len}):</strong>
      Largest power of 2 ≤ ${len} is <code>2^${k} = ${blockLen}</code>.
      Two blocks picked: <code>table[${k}][${left}] = ${v1}</code> (interval [${left}..${left + blockLen - 1}])
      and <code>table[${k}][${rightStart}] = ${v2}</code> (interval [${rightStart}..${right}]).
      Answer = <code>min(${v1}, ${v2}) = <strong>${ans}</strong></code>.
    </div>
    ${rebuildNote}
  `;

  const tbl = document.getElementById("sparse-table-viz");
  let html = "<thead><tr><th>k (2^k)</th>";
  for (let i = 0; i < st.n; i++) {
    html += `<th>i = ${i}</th>`;
  }
  html += "</tr></thead><tbody>";

  st.table.forEach((row, rowK) => {
    const bLen = 2 ** rowK;
    html += `<tr><th>k=${rowK} (len ${bLen})</th>`;
    for (let i = 0; i < st.n; i++) {
      if (i >= row.length) {
        html += `<td class="unused">—</td>`;
      } else {
        const isL = rowK === k && i === left;
        const isR = rowK === k && i === rightStart;
        let cls = "";
        if (isL && isR) cls = "pick-both";
        else if (isL) cls = "pick-left";
        else if (isR) cls = "pick-right";
        html += `<td class="${cls}" title="min of [${i}..${i + bLen - 1}]">${row[i]}</td>`;
      }
    }
    html += "</tr>";
  });
  html += "</tbody>";
  tbl.innerHTML = html;
}

function renderSegmentTreeViz(left, right) {
  const seg = buildSegmentTree(state.values);
  const { answer, nodeState } = traceSegmentQuery(seg, left, right);
  const updatePath =
    state.lastAction === "update" && state.lastUpdate
      ? traceSegmentUpdatePath(seg.n, state.lastUpdate.index)
      : new Set();

  const explain = document.getElementById("segtree-explain");
  if (state.lastAction === "update" && state.lastUpdate) {
    explain.innerHTML = `
      <div>
        <strong>Point Update <code>update(${state.lastUpdate.index}, ${state.lastUpdate.value})</code>:</strong>
        Only the highlighted nodes (<strong>${updatePath.size}</strong> nodes along one leaf-to-root path) were recomputed; all unrelated branches remained intact. (Current query [${left}, ${right}] = <strong>${answer}</strong>)
      </div>
    `;
  } else {
    const insideCount = Object.values(nodeState).filter((s) => s === "inside").length;
    const partialCount = Object.values(nodeState).filter((s) => s === "partial").length;
    explain.innerHTML = `
      <div>
        <strong>Query [${left}, ${right}] = ${answer}:</strong>
        Read directly from <strong>${insideCount}</strong> complete-overlap node(s) (green), after splitting <strong>${partialCount}</strong> partial-overlap node(s) (amber).
      </div>
    `;
  }

  // Compute node (x, y) coordinates via in-order / range midpoint layout
  const svg = document.getElementById("segtree-svg");
  const width = 920;
  const maxDepth = Math.ceil(Math.log2(seg.n)) + 1;
  const height = Math.max(260, maxDepth * 68 + 45);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  const coords = {};
  const padX = 52;
  const usableW = width - 2 * padX;

  function layout(node, start, end, depth) {
    const centerRatio = ((start + end) / 2) / Math.max(1, seg.n - 1);
    const x = seg.n === 1 ? width / 2 : padX + centerRatio * usableW;
    const y = 36 + depth * 66;
    coords[node] = { x, y, start, end };
    if (start === end) return;
    const mid = Math.floor((start + end) / 2);
    layout(2 * node, start, mid, depth + 1);
    layout(2 * node + 1, mid + 1, end, depth + 1);
  }
  layout(1, 0, seg.n - 1, 0);

  let markup = "";

  // Edges first
  Object.keys(coords).forEach((key) => {
    const node = Number(key);
    const { x, y, start, end } = coords[node];
    if (start !== end) {
      [2 * node, 2 * node + 1].forEach((child) => {
        if (coords[child]) {
          const highlight = updatePath.has(node) && updatePath.has(child);
          markup += `<line x1="${x}" y1="${y}" x2="${coords[child].x}" y2="${coords[child].y}" stroke="${
            highlight ? "#4166a8" : "#cbd5db"
          }" stroke-width="${highlight ? 3 : 2}"/>`;
        }
      });
    }
  });

  // Nodes on top
  Object.keys(coords).forEach((key) => {
    const node = Number(key);
    const { x, y, start, end } = coords[node];
    const val = seg.tree[node];

    let fill = "#ffffff";
    let stroke = "#627684";
    let textColor = "#162632";

    if (updatePath.has(node)) {
      fill = "#dde8fb";
      stroke = "#4166a8";
    } else if (nodeState[node] === "inside") {
      fill = "#d5f2e6";
      stroke = "#1e8765";
    } else if (nodeState[node] === "partial") {
      fill = "#fff1d6";
      stroke = "#c9831e";
    } else if (nodeState[node] === "outside") {
      fill = "#f2f5f7";
      stroke = "#b7c3ca";
      textColor = "#7d8b94";
    }

    const r = seg.n > 6 ? 21 : 24;
    markup += `
      <g>
        <circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
        <text x="${x}" y="${y + 4}" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="${textColor}">${val}</text>
        <text x="${x}" y="${y + r + 14}" text-anchor="middle" font-family="Menlo, monospace" font-size="11" fill="#4f606b">[${start}..${end}]</text>
      </g>
    `;
  });

  svg.innerHTML = markup;
}

function refreshAllViews() {
  clampInputs();
  renderRoadStrip();
  const { left, right } = state.lastQuery;
  renderLinearTrace(left, right);
  renderSparseTableViz(left, right);
  renderSegmentTreeViz(left, right);
}

/* ---------- Event Handlers ---------- */

function handleQuery() {
  const l = Number(document.getElementById("q-left").value);
  const r = Number(document.getElementById("q-right").value);
  const n = state.values.length;
  const banner = document.getElementById("query-result");

  if (!Number.isInteger(l) || !Number.isInteger(r) || l < 0 || r >= n || l > r) {
    banner.className = "result-banner error";
    banner.textContent = `IndexError: invalid inclusive range [${l}, ${r}] for length ${n}. (Requires 0 ≤ L ≤ R < ${n})`;
    return;
  }

  state.lastQuery = { left: l, right: r };
  state.lastAction = "query";
  let ans = Infinity;
  let winIdx = l;
  for (let i = l; i <= r; i++) {
    if (state.values[i] < ans) {
      ans = state.values[i];
      winIdx = i;
    }
  }

  banner.className = "result-banner";
  banner.innerHTML = `<strong>Answer:</strong> <code>query(${l}, ${r}) = ${ans}</code> (lowest score at segment <strong>${winIdx}</strong>).`;
  refreshAllViews();
}

function handleUpdate() {
  const idx = Number(document.getElementById("u-index").value);
  const val = Number(document.getElementById("u-value").value);
  const n = state.values.length;
  const banner = document.getElementById("update-result");

  if (!Number.isInteger(idx) || idx < 0 || idx >= n || Number.isNaN(val)) {
    banner.className = "result-banner error";
    banner.textContent = `IndexError: invalid index ${idx} for length ${n}.`;
    return;
  }

  const oldVal = state.values[idx];
  state.values[idx] = val;
  state.lastUpdate = { index: idx, value: val };
  state.lastAction = "update";

  banner.className = "result-banner subtle";
  banner.innerHTML = `<strong>Updated:</strong> Segment ${idx} changed <code>${oldVal} → ${val}</code>. Segment Tree refreshed only 1 path; Sparse Table rebuilt completely.`;

  // Update current query banner too so answer stays accurate
  const { left, right } = state.lastQuery;
  let ans = Infinity;
  for (let i = left; i <= right; i++) ans = Math.min(ans, state.values[i]);
  document.getElementById("query-result").className = "result-banner";
  document.getElementById("query-result").innerHTML =
    `<strong>Current Query:</strong> <code>query(${left}, ${right}) = ${ans}</code>`;

  refreshAllViews();
}

function setPreset(arr, l, r) {
  state.values = arr.slice();
  state.lastQuery = { left: l, right: r };
  state.lastUpdate = null;
  state.lastAction = "query";
  handleQuery();
}

/* ---------- Benchmark Charts (from benchmark.csv) ---------- */

function drawLineChart(svg, seriesList, yLabel, maxValOverride) {
  const W = 900, H = 410;
  const L = 92, R = 42, T = 36, B = 84;
  const pw = W - L - R;
  const ph = H - T - B;

  const allVals = seriesList.flatMap((s) => s.values);
  const maxVal = maxValOverride || Math.max(...allVals) * 1.1;

  const xPos = (i) => L + (i * pw) / (BENCHMARK_DATA.length - 1);
  const yPos = (v) => T + ph - (v / maxVal) * ph;

  let out = "";
  for (let k = 0; k <= 5; k++) {
    const yy = T + (k * ph) / 5;
    const val = maxVal * (1 - k / 5);
    out += `<line x1="${L}" y1="${yy.toFixed(1)}" x2="${W - R}" y2="${yy.toFixed(1)}" stroke="#e3eaee"/>`;
    out += `<text x="${L - 12}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-family="Arial" font-size="13" fill="#4f606b">${val >= 100 ? val.toFixed(0) : val.toFixed(1)}</text>`;
  }

  seriesList.forEach((s) => {
    const pts = s.values.map((v, i) => `${xPos(i).toFixed(1)},${yPos(v).toFixed(1)}`).join(" ");
    out += `<polyline fill="none" stroke="${s.color}" stroke-width="3.2" points="${pts}"/>`;
    s.values.forEach((v, i) => {
      const cx = xPos(i).toFixed(1);
      const cy = yPos(v).toFixed(1);
      out += `<circle cx="${cx}" cy="${cy}" r="5.5" fill="${s.color}"><title>${s.label} (n=${BENCHMARK_DATA[i].n}): ${v.toFixed(2)} ms</title></circle>`;
      if (s.showLabels) {
        out += `<text x="${cx}" y="${(Number(cy) - 10).toFixed(1)}" text-anchor="middle" font-family="Arial" font-size="12" font-weight="bold" fill="${s.color}">${v >= 100 ? v.toFixed(0) : v.toFixed(1)} ms</text>`;
      }
    });
  });

  BENCHMARK_DATA.forEach((d, i) => {
    out += `<text x="${xPos(i).toFixed(1)}" y="${T + ph + 24}" text-anchor="middle" font-family="Arial" font-size="13" fill="#32424d">n = ${d.n.toLocaleString()}</text>`;
  });

  out += `<text transform="translate(22 ${T + ph / 2}) rotate(-90)" text-anchor="middle" font-family="Arial" font-size="13" fill="#4f606b">${yLabel}</text>`;

  // Legend
  seriesList.forEach((s, i) => {
    const xx = L + i * 245;
    const yy = T + ph + 56;
    out += `<line x1="${xx}" y1="${yy}" x2="${xx + 26}" y2="${yy}" stroke="${s.color}" stroke-width="3.2"/>`;
    out += `<text x="${xx + 34}" y="${yy + 4}" font-family="Arial" font-size="13" fill="#21323d">${s.label}</text>`;
  });

  svg.innerHTML = out;
}

function drawBreakdownChart(svg) {
  const d = BENCHMARK_DATA[3]; // n = 50,000
  const W = 900, H = 410;
  const L = 92, R = 42, T = 40, B = 84;
  const pw = W - L - R;
  const ph = H - T - B;
  const maxVal = 60;

  const bars = [
    { label: "Sparse Table (5k static)", build: d.stBuild, ops: d.stQ5k, opsLabel: "Query (5k)" },
    { label: "Segment Tree (5k static)", build: d.segBuild, ops: d.segQ5k, opsLabel: "Query (5k)" },
    { label: "Segment Tree (1k update+query)", build: d.segBuild, ops: d.segDynOps, opsLabel: "1k Update+Query" }
  ];

  const yPos = (v) => T + ph - (v / maxVal) * ph;
  let out = "";

  for (let k = 0; k <= 6; k++) {
    const val = (maxVal / 6) * (6 - k);
    const yy = T + (k * ph) / 6;
    out += `<line x1="${L}" y1="${yy.toFixed(1)}" x2="${W - R}" y2="${yy.toFixed(1)}" stroke="#e3eaee"/>`;
    out += `<text x="${L - 12}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-family="Arial" font-size="13" fill="#4f606b">${val.toFixed(0)} ms</text>`;
  }

  const slotW = pw / bars.length;
  const barW = 110;

  bars.forEach((b, i) => {
    const x = L + i * slotW + (slotW - barW) / 2;
    const yBuildTop = yPos(b.build);
    const hBuild = yPos(0) - yBuildTop;
    const total = b.build + b.ops;
    const yTotalTop = yPos(total);
    const hOps = yBuildTop - yTotalTop;

    out += `<rect x="${x}" y="${yBuildTop.toFixed(1)}" width="${barW}" height="${hBuild.toFixed(1)}" fill="#163449"><title>Build: ${b.build.toFixed(2)} ms</title></rect>`;
    out += `<rect x="${x}" y="${yTotalTop.toFixed(1)}" width="${barW}" height="${hOps.toFixed(1)}" fill="#217a78"><title>${b.opsLabel}: ${b.ops.toFixed(2)} ms</title></rect>`;

    out += `<text x="${x + barW / 2}" y="${(yTotalTop - 10).toFixed(1)}" text-anchor="middle" font-family="Arial" font-size="13" font-weight="bold" fill="#162632">Total ${total.toFixed(2)} ms</text>`;
    out += `<text x="${x + barW / 2}" y="${T + ph + 24}" text-anchor="middle" font-family="Arial" font-size="13" fill="#32424d">${b.label}</text>`;
    out += `<text x="${x + barW / 2}" y="${T + ph + 42}" text-anchor="middle" font-family="Arial" font-size="12" fill="#52636e">Build ${b.build.toFixed(1)} + Ops ${b.ops.toFixed(1)} ms</text>`;
  });

  // Legend
  out += `<rect x="${L}" y="${H - 22}" width="16" height="12" fill="#163449"/>`;
  out += `<text x="${L + 22}" y="${H - 12}" font-family="Arial" font-size="13" fill="#21323d">One-time Build Time</text>`;
  out += `<rect x="${L + 200}" y="${H - 22}" width="16" height="12" fill="#217a78"/>`;
  out += `<text x="${L + 222}" y="${H - 12}" font-family="Arial" font-size="13" fill="#21323d">Query / Dynamic Batch Time</text>`;

  svg.innerHTML = out;
}

function renderChartMode(mode) {
  const interBox = document.getElementById("interactive-chart-box");
  const offBox = document.getElementById("official-svg-box");
  const svg = document.getElementById("bench-svg");
  const caption = document.getElementById("chart-caption");
  const takeaway = document.getElementById("chart-takeaway");

  if (mode === "official") {
    interBox.style.display = "none";
    offBox.style.display = "block";
    return;
  }

  interBox.style.display = "block";
  offBox.style.display = "none";

  if (mode === "static") {
    caption.textContent = "5,000 Static Queries (Total Time = Build + Query Batch, in ms)";
    drawLineChart(
      svg,
      [
        { label: "Linear scan", color: "#c15a42", values: BENCHMARK_DATA.map((d) => d.linearQ5k), showLabels: true },
        { label: "Sparse table", color: "#217a78", values: BENCHMARK_DATA.map((d) => d.stTotal), showLabels: false },
        { label: "Segment tree", color: "#4166a8", values: BENCHMARK_DATA.map((d) => d.segTotal), showLabels: false }
      ],
      "Median total time (ms)"
    );
    takeaway.innerHTML =
      "<strong>Observation:</strong> Linear Scan explodes up to <strong>1,701 ms</strong> at n = 50,000, while Sparse Table (45.0 ms) and Segment Tree (50.9 ms) stay near the bottom.";
  } else if (mode === "breakdown") {
    caption.textContent = "At n = 50,000: Build Cost vs Query/Update Cost Breakdown";
    drawBreakdownChart(svg);
    takeaway.innerHTML =
      "<strong>Key Insight:</strong> Sparse Table queries execute in just <strong>1.55 ms</strong> (O(1)), but preprocessing costs <strong>43.48 ms</strong>. Segment Tree builds much faster (<strong>13.96 ms</strong>) and supports O(log n) updates.";
  } else if (mode === "dynamic") {
    caption.textContent = "Dynamic Workload: Segment Tree Build + 1,000 Alternating Update & Query Pairs";
    drawLineChart(
      svg,
      [
        { label: "Segment tree (build + 1k update/query)", color: "#4166a8", values: BENCHMARK_DATA.map((d) => d.segDynTotal), showLabels: true },
        { label: "Sparse table (1 single rebuild cost)", color: "#c15a42", values: BENCHMARK_DATA.map((d) => d.stBuild), showLabels: true }
      ],
      "Time (ms)",
      52
    );
    takeaway.innerHTML =
      "<strong>Dynamic Advantage:</strong> At n = 50,000, the Segment Tree completes build plus <strong>1,000</strong> update-query pairs in <strong>24.71 ms</strong>—less than the time required for a single Sparse Table rebuild (<strong>43.48 ms</strong>).";
  }
}

function populateSummaryTable() {
  const tbl = document.getElementById("bench-summary-table");
  let html = `
    <thead>
      <tr>
        <th>n (segments)</th>
        <th>Linear (5k queries)</th>
        <th>Sparse Build</th>
        <th>Sparse (5k queries)</th>
        <th>Sparse Total</th>
        <th>SegTree Build</th>
        <th>SegTree (5k queries)</th>
        <th>SegTree Total</th>
        <th>SegTree (1k update+query total)</th>
      </tr>
    </thead>
    <tbody>
  `;
  BENCHMARK_DATA.forEach((d) => {
    html += `
      <tr>
        <td><b>${d.n.toLocaleString()}</b></td>
        <td>${d.linearQ5k.toFixed(2)} ms</td>
        <td>${d.stBuild.toFixed(2)} ms</td>
        <td>${d.stQ5k.toFixed(2)} ms</td>
        <td><b>${d.stTotal.toFixed(2)} ms</b></td>
        <td>${d.segBuild.toFixed(2)} ms</td>
        <td>${d.segQ5k.toFixed(2)} ms</td>
        <td><b>${d.segTotal.toFixed(2)} ms</b></td>
        <td><b>${d.segDynTotal.toFixed(2)} ms</b></td>
      </tr>
    `;
  });
  html += "</tbody>";
  tbl.innerHTML = html;
}

/* ---------- Boot ---------- */

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("btn-query").addEventListener("click", handleQuery);
  document.getElementById("btn-update").addEventListener("click", handleUpdate);

  document.getElementById("preset-case").addEventListener("click", () => setPreset([8, 3, 5, 3, 9], 1, 3));
  document.getElementById("preset-8").addEventListener("click", () => setPreset([8, 3, 5, 3, 9, 6, 2, 7], 1, 4));
  document.getElementById("preset-neg").addEventListener("click", () => setPreset([-4, -2, -8, 0, 5, -1], 0, 4));
  document.getElementById("preset-rand").addEventListener("click", () => {
    const arr = Array.from({ length: 8 }, () => Math.floor(Math.random() * 20) - 3);
    setPreset(arr, 1, 6);
  });

  // Approach Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
    });
  });

  // Chart Tabs
  document.querySelectorAll(".chart-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".chart-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderChartMode(btn.dataset.chart);
    });
  });

  populateSummaryTable();
  renderChartMode("static");
  handleQuery();
});
