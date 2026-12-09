import { api } from "../api.js";
import { CHART_PALETTE, drawLineChart, drawPieChart } from "../charts.js";
import { onMetadataChange, store } from "../state.js";
import { $, showToast, switchView } from "../ui.js";
const fcState = {
    selectedCountries: [],
    range: "all",
    type: "",
    tier: "",
    journal: "",
};
function getMatchingJournals() {
    return store.journals.filter((j) => {
        if (fcState.type && j.type !== fcState.type)
            return false;
        if (fcState.tier && j.tier !== fcState.tier)
            return false;
        return true;
    });
}
function populateJournalFilter() {
    const journalSel = $("fc-filter-journal");
    const matching = getMatchingJournals();
    if (fcState.journal && !matching.some((j) => j.abbr === fcState.journal)) {
        fcState.journal = "";
    }
    if (matching.length === 0) {
        journalSel.innerHTML = `<option value="">no matching journals</option>`;
        journalSel.value = "";
        journalSel.disabled = true;
        return;
    }
    journalSel.disabled = false;
    journalSel.innerHTML =
        `<option value="">select journal (All)</option>` +
            matching.map((j) => `<option value="${j.abbr}">${j.abbr}</option>`).join("");
    journalSel.value = fcState.journal;
}
function populateFilters() {
    const typeSel = $("fc-filter-type");
    const tierSel = $("fc-filter-tier");
    typeSel.innerHTML =
        `<option value="">filter by category (All)</option>` +
            (store.summary?.types ?? []).map((t) => `<option value="${t}">${t}</option>`).join("");
    tierSel.innerHTML =
        `<option value="">filter by tier (All)</option>` +
            (store.summary?.tiers ?? []).map((t) => `<option value="${t}">${t}</option>`).join("");
    typeSel.value = fcState.type;
    tierSel.value = fcState.tier;
    populateJournalFilter();
}
function syncRangeButtons() {
    document.querySelectorAll("#fc-range-group .range-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.range === fcState.range);
    });
}
function updateResetButtonState() {
    const isDefault = fcState.type === "" &&
        fcState.tier === "" &&
        fcState.journal === "";
    $("fc-reset-filters").disabled = isDefault;
}
function getDefaultCountryCode() {
    if (store.countries.length === 0)
        return null;
    const hasUS = store.countries.some((c) => c.code === "US");
    return hasUS ? "US" : store.countries[0].code;
}
function renderSidebar() {
    const list = $("fc-country-list");
    list.innerHTML = "";
    store.countries.forEach((c) => {
        const btn = document.createElement("button");
        const isActive = fcState.selectedCountries.includes(c.code);
        btn.className = `sidebar-item ${isActive ? "active" : ""}`;
        btn.innerHTML = `<span>${c.english}</span><span>${isActive ? "✓" : ""}</span>`;
        btn.addEventListener("click", () => {
            if (isActive && fcState.selectedCountries.length > 1) {
                fcState.selectedCountries = fcState.selectedCountries.filter((code) => code !== c.code);
            }
            else if (!isActive) {
                fcState.selectedCountries.push(c.code);
            }
            renderSidebar();
            void loadCharts();
        });
        list.appendChild(btn);
    });
}
function renderActiveToolbar(res) {
    const chipsEl = $("fc-active-chips");
    const scopeEl = $("fc-scope-badges");
    const canRemove = fcState.selectedCountries.length > 1;
    const chipItems = res.series.length > 0
        ? res.series.map((s, idx) => ({
            code: s.code,
            name: s.name,
            color: CHART_PALETTE[idx % CHART_PALETTE.length],
        }))
        : fcState.selectedCountries.map((code, idx) => {
            const found = store.countries.find((c) => c.code === code);
            return {
                code,
                name: found?.english ?? code,
                color: CHART_PALETTE[idx % CHART_PALETTE.length],
            };
        });
    chipsEl.innerHTML = chipItems
        .map(({ code, name, color }) => `<span class="fc-chip">
        <span class="fc-chip-dot" style="background:${color}"></span>
        <span>${name}</span>
        ${canRemove
        ? `<button type="button" class="fc-chip-remove" data-remove-country="${code}" title="Remove ${name}" aria-label="Remove ${name}">&times;</button>`
        : ""}
      </span>`)
        .join("");
    const badges = [];
    if (res.years.length > 0) {
        const startYr = res.years[0];
        const endYr = res.years[res.years.length - 1];
        const spanText = startYr === endYr ? String(startYr) : `${startYr} – ${endYr}`;
        badges.push(`<span class="fc-scope-pill">${spanText}</span>`);
    }
    if (fcState.type) {
        badges.push(`<span class="fc-scope-pill is-filter">Category: ${fcState.type}</span>`);
    }
    if (fcState.tier) {
        badges.push(`<span class="fc-scope-pill is-filter">Tier: ${fcState.tier}</span>`);
    }
    if (fcState.journal) {
        badges.push(`<span class="fc-scope-pill is-filter">Journal: ${fcState.journal}</span>`);
    }
    scopeEl.innerHTML = badges.join("");
}
function renderKpis(res) {
    const isSingle = res.metrics.mode === "single";
    const kpi2ValEl = $("fc-kpi2-val");
    kpi2ValEl.classList.remove("is-positive", "is-negative");
    const yearSpan = res.years.length > 0
        ? `${res.years[0]} – ${res.years[res.years.length - 1]}`
        : "No years";
    if (isSingle) {
        const s = res.series[0];
        const totalVol = res.metrics.total_volume ?? s?.total ?? 0;
        const rate = res.metrics.growth_rate ?? s?.growth_rate ?? 0;
        // 1. Total Volume
        $("fc-kpi1-label").textContent = "total volume";
        $("fc-kpi1-val").textContent = totalVol.toLocaleString();
        $("fc-kpi1-sub").textContent = yearSpan;
        // 2. Annual Trend (OLS)
        const slope = res.metrics.trend_slope ?? s?.trend_slope;
        $("fc-kpi2-label").textContent = "annual trend";
        kpi2ValEl.textContent = `${rate >= 0 ? "+" : ""}${rate}%/yr`;
        if (rate > 0)
            kpi2ValEl.classList.add("is-positive");
        else if (rate < 0)
            kpi2ValEl.classList.add("is-negative");
        if (slope !== undefined && res.years.length >= 2) {
            $("fc-kpi2-sub").textContent = `${slope >= 0 ? "+" : ""}${slope.toFixed(1)} / yr (OLS fit)`;
        }
        else {
            $("fc-kpi2-sub").textContent = "OLS linear trend";
        }
        // 3. Peak Year
        $("fc-kpi3-label").textContent = "peak year";
        if (s && s.values.length > 0) {
            let maxVal = -1;
            let peakIdx = 0;
            s.values.forEach((v, idx) => {
                if (v > maxVal) {
                    maxVal = v;
                    peakIdx = idx;
                }
            });
            if (maxVal > 0 && res.years[peakIdx] !== undefined) {
                $("fc-kpi3-val").textContent = String(res.years[peakIdx]);
                $("fc-kpi3-sub").textContent = `${maxVal.toLocaleString()} publications`;
            }
            else {
                $("fc-kpi3-val").textContent = "--";
                $("fc-kpi3-sub").textContent = "No publications";
            }
        }
        else {
            $("fc-kpi3-val").textContent = "--";
            $("fc-kpi3-sub").textContent = "No data";
        }
        // 4. Yearly Average
        $("fc-kpi4-label").textContent = "yearly average";
        const avg = res.years.length > 0 ? totalVol / res.years.length : 0;
        $("fc-kpi4-val").textContent = avg.toFixed(1);
        $("fc-kpi4-sub").textContent = `across ${res.years.length} year(s)`;
        return;
    }
    // 多國比較模式
    const combined = res.series.reduce((sum, s) => sum + s.total, 0);
    const topSeries = [...res.series].sort((a, b) => b.total - a.total)[0];
    const bestSeries = [...res.series].sort((a, b) => b.growth_rate - a.growth_rate)[0];
    const mostText = String(res.metrics.most_contribute ?? "-");
    const bestText = String(res.metrics.best_growth ?? "-");
    // 1. Most Contribute
    $("fc-kpi1-label").textContent = "most contribute";
    $("fc-kpi1-val").textContent = mostText;
    $("fc-kpi1-sub").textContent =
        topSeries && !mostText.includes("(")
            ? `${topSeries.total.toLocaleString()} publications`
            : "highest total volume";
    // 2. Best Growth
    $("fc-kpi2-label").textContent = "leading annual trend%/yr";
    kpi2ValEl.textContent = bestText;
    $("fc-kpi2-sub").textContent =
        bestSeries && !bestText.includes("%")
            ? `${bestSeries.growth_rate >= 0 ? "+" : ""}${bestSeries.growth_rate}%`
            : "leading growth rate";
    // 3. Combined Volume
    $("fc-kpi3-label").textContent = "combined volume";
    $("fc-kpi3-val").textContent = combined.toLocaleString();
    $("fc-kpi3-sub").textContent = `across ${res.series.length} countries`;
    // 4. Selected Scope
    $("fc-kpi4-label").textContent = "selected scope";
    $("fc-kpi4-val").textContent = `${res.years.length} yrs`;
    $("fc-kpi4-sub").textContent = yearSpan;
}
function renderTrendSidePanel(res) {
    const highlightsEl = $("fc-trend-highlights");
    const table = $("fc-yearly-table");
    const thead = table.querySelector("thead");
    const tbody = table.querySelector("tbody");
    if (res.years.length === 0 || res.series.length === 0) {
        highlightsEl.innerHTML = "";
        thead.innerHTML = "";
        tbody.innerHTML = `<tr><td colspan="3">No data available</td></tr>`;
        return;
    }
    const isSingle = res.metrics.mode === "single";
    if (isSingle) {
        const s = res.series[0];
        // Lowest Year
        let minVal = Infinity;
        let minIdx = 0;
        s.values.forEach((v, idx) => {
            if (v < minVal) {
                minVal = v;
                minIdx = idx;
            }
        });
        const sorted = [...s.values].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        const median = sorted.length === 0
            ? 0
            : sorted.length % 2 === 1
                ? sorted[mid]
                : (sorted[mid - 1] + sorted[mid]) / 2;
        highlightsEl.innerHTML = `
      <div class="fc-mini-card">
        <div class="fc-mini-label">Lowest Year</div>
        <div class="fc-mini-val">${res.years[minIdx]}</div>
        <div class="fc-mini-sub">${minVal.toLocaleString()} publications</div>
      </div>
      <div class="fc-mini-card">
        <div class="fc-mini-label">Yearly Median</div>
        <div class="fc-mini-val">${Number.isInteger(median) ? median.toLocaleString() : median.toFixed(1)}</div>
        <div class="fc-mini-sub">midpoint per year</div>
      </div>
    `;
        thead.innerHTML = `<tr><th>Year</th><th>Count</th><th>YoY</th></tr>`;
        const rows = [];
        for (let i = res.years.length - 1; i >= 0; i--) {
            const val = s.values[i] ?? 0;
            let yoyHtml = `<span class="yoy-flat">—</span>`;
            if (i > 0) {
                const diff = val - (s.values[i - 1] ?? 0);
                if (diff > 0)
                    yoyHtml = `<span class="yoy-up">+${diff}</span>`;
                else if (diff < 0)
                    yoyHtml = `<span class="yoy-down">${diff}</span>`;
                else
                    yoyHtml = `<span class="yoy-flat">0</span>`;
            }
            rows.push(`<tr><td>${res.years[i]}</td><td>${val.toLocaleString()}</td><td>${yoyHtml}</td></tr>`);
        }
        tbody.innerHTML = rows.join("");
        return;
    }
    // 多國比較模式：單年最高點 ＋ 最新年份領先國
    let peakVal = -1;
    let peakYear = res.years[0];
    let peakCountry = "-";
    res.series.forEach((s) => {
        s.values.forEach((v, idx) => {
            if (v > peakVal) {
                peakVal = v;
                peakYear = res.years[idx];
                peakCountry = s.name;
            }
        });
    });
    const lastIdx = res.years.length - 1;
    let leaderName = "-";
    let leaderVal = -1;
    res.series.forEach((s) => {
        const v = s.values[lastIdx] ?? 0;
        if (v > leaderVal) {
            leaderVal = v;
            leaderName = s.name;
        }
    });
    highlightsEl.innerHTML = `
    <div class="fc-mini-card">
      <div class="fc-mini-label">Peak Single Year</div>
      <div class="fc-mini-val">${peakYear} (${peakVal.toLocaleString()})</div>
      <div class="fc-mini-sub">${peakCountry}</div>
    </div>
    <div class="fc-mini-card">
      <div class="fc-mini-label">${res.years[lastIdx]} Leader</div>
      <div class="fc-mini-val">${leaderName}</div>
      <div class="fc-mini-sub">${leaderVal.toLocaleString()} publications</div>
    </div>
  `;
    thead.innerHTML = `<tr><th>Year</th>${res.series
        .map((s, idx) => {
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        return `<th title="${s.name}"><span class="fc-th-dot" style="background:${color}"></span>${s.code}</th>`;
    })
        .join("")}</tr>`;
    const rows = [];
    for (let i = res.years.length - 1; i >= 0; i--) {
        const cells = res.series
            .map((s) => `<td>${(s.values[i] ?? 0).toLocaleString()}</td>`)
            .join("");
        rows.push(`<tr><td>${res.years[i]}</td>${cells}</tr>`);
    }
    tbody.innerHTML = rows.join("");
}
function renderPieBreakdown(res) {
    const legendEl = $("fc-pie-legend");
    const journalMap = new Map(store.journals.map((j) => [j.abbr.toLowerCase(), j]));
    const isJournalPie = res.metrics.mode === "single" ||
        res.pie.some((slice) => journalMap.has(slice.label.toLowerCase()));
    $("fc-pie-title").textContent = isJournalPie
        ? "Journal Share Distribution"
        : "Country Share Distribution";
    $("fc-pie-sub").textContent = isJournalPie
        ? `${res.pie.length} journal(s) in current scope`
        : `Share across ${res.pie.length} selected countries`;
    const total = res.pie.reduce((sum, s) => sum + s.value, 0);
    if (total === 0 || res.pie.length === 0) {
        legendEl.innerHTML = `<div class="fc-mix-empty">No publications in current filter.</div>`;
        return;
    }
    legendEl.innerHTML = res.pie
        .map((slice, idx) => {
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        const pct = (slice.value / total) * 100;
        const meta = journalMap.get(slice.label.toLowerCase());
        const badge = meta ? `<span class="fc-tier-badge">Tier ${meta.tier}</span>` : "";
        const titleAttr = meta ? `title="${meta.full} (${meta.type})"` : "";
        return `<div class="fc-legend-item" ${titleAttr}>
        <div class="fc-legend-top">
          <span class="fc-legend-name">
            <span class="fc-legend-dot" style="background:${color}"></span>
            <span class="fc-legend-label">${slice.label}</span>
            ${badge}
          </span>
          <span class="fc-legend-val"><strong>${slice.value.toLocaleString()}</strong> (${pct.toFixed(1)}%)</span>
        </div>
        <div class="fc-bar-track">
          <div class="fc-bar-fill" style="width:${Math.max(pct, 1.5)}%; background:${color}"></div>
        </div>
      </div>`;
    })
        .join("");
}
function renderMixOrComparison(res) {
    const container = $("fc-mix-content");
    const isSingle = res.metrics.mode === "single";
    if (isSingle) {
        $("fc-mix-title").textContent = "Category & Tier Breakdown";
        $("fc-mix-sub").textContent = "Grouped by journal metadata";
        const total = res.pie.reduce((sum, s) => sum + s.value, 0);
        if (total === 0 || res.pie.length === 0) {
            container.innerHTML = `<div class="fc-mix-empty">No breakdown data available.</div>`;
            return;
        }
        const journalMap = new Map(store.journals.map((j) => [j.abbr.toLowerCase(), j]));
        const tierTotals = new Map();
        const typeTotals = new Map();
        res.pie.forEach((slice) => {
            const meta = journalMap.get(slice.label.toLowerCase());
            const tierKey = meta ? `Tier ${meta.tier}` : "Other";
            const typeKey = meta ? meta.type : "Other";
            tierTotals.set(tierKey, (tierTotals.get(tierKey) ?? 0) + slice.value);
            typeTotals.set(typeKey, (typeTotals.get(typeKey) ?? 0) + slice.value);
        });
        const renderGroup = (title, entries, colorOffset) => {
            const sorted = [...entries].sort((a, b) => b[1] - a[1]);
            const items = sorted
                .map(([label, val], idx) => {
                const pct = (val / total) * 100;
                const color = CHART_PALETTE[(idx + colorOffset) % CHART_PALETTE.length];
                return `<div class="fc-legend-item">
            <div class="fc-legend-top">
              <span class="fc-legend-name">
                <span class="fc-legend-dot" style="background:${color}"></span>
                <span class="fc-legend-label">${label}</span>
              </span>
              <span class="fc-legend-val"><strong>${val.toLocaleString()}</strong> (${pct.toFixed(1)}%)</span>
            </div>
            <div class="fc-bar-track">
              <div class="fc-bar-fill" style="width:${Math.max(pct, 1.5)}%; background:${color}"></div>
            </div>
          </div>`;
            })
                .join("");
            return `<div class="fc-mix-section">
        <div class="fc-mix-section-title">${title}</div>
        <div class="fc-mix-list">${items}</div>
      </div>`;
        };
        container.innerHTML =
            renderGroup("By Tier", Array.from(tierTotals.entries()), 0) +
                renderGroup("By Category", Array.from(typeTotals.entries()), 3);
        return;
    }
    // 多國比較模式：國家指標橫向對照表
    $("fc-mix-title").textContent = "Country Comparison";
    $("fc-mix-sub").textContent = `${res.series.length} selected countries`;
    if (res.series.length === 0) {
        container.innerHTML = `<div class="fc-mix-empty">Select countries to compare.</div>`;
        return;
    }
    const ranked = res.series
        .map((s, originalIdx) => {
        const avg = res.years.length > 0 ? s.total / res.years.length : 0;
        let peakVal = -1;
        let peakIdx = 0;
        s.values.forEach((v, i) => {
            if (v > peakVal) {
                peakVal = v;
                peakIdx = i;
            }
        });
        const peakText = peakVal > 0 && res.years[peakIdx] !== undefined
            ? `${res.years[peakIdx]} (${peakVal})`
            : "--";
        return { s, color: CHART_PALETTE[originalIdx % CHART_PALETTE.length], avg, peakText };
    })
        .sort((a, b) => b.s.total - a.s.total);
    const rows = ranked
        .map(({ s, color, avg, peakText }) => {
        const rateClass = s.growth_rate > 0 ? "yoy-up" : s.growth_rate < 0 ? "yoy-down" : "yoy-flat";
        const rateText = `${s.growth_rate >= 0 ? "+" : ""}${s.growth_rate}%`;
        return `<tr>
        <td>
          <span class="fc-compare-country">
            <span class="fc-legend-dot" style="background:${color}"></span>
            <span>${s.name}</span>
          </span>
        </td>
        <td><strong>${s.total.toLocaleString()}</strong></td>
        <td>${avg.toFixed(1)}</td>
        <td>${peakText}</td>
        <td class="${rateClass}">${rateText}</td>
      </tr>`;
    })
        .join("");
    container.innerHTML = `<div class="fc-compare-wrap">
    <table class="fc-compare-table">
      <thead>
        <tr><th>Country</th><th>Total</th><th>Avg/yr</th><th>Peak</th><th>Trend/yr</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}
async function loadCharts() {
    if (fcState.selectedCountries.length === 0) {
        const def = getDefaultCountryCode();
        if (def)
            fcState.selectedCountries = [def];
    }
    try {
        const res = await api.getCountryAnalytics({
            countries: fcState.selectedCountries,
            range: fcState.range,
            type: fcState.type,
            tier: fcState.tier,
            journal: fcState.journal,
        });
        const isSingle = res.metrics.mode === "single";
        $("fc-subtitle").textContent = isSingle
            ? "watch the tendency about single country"
            : "watch the tendency about multiple countries";
        renderActiveToolbar(res);
        renderKpis(res);
        renderTrendSidePanel(res);
        renderPieBreakdown(res);
        renderMixOrComparison(res);
        drawLineChart($("fc-line-canvas"), res.years, res.series);
        drawPieChart($("fc-pie-canvas"), res.pie, {
            showLegend: false,
            donut: true,
            centerLabel: "publications",
        });
    }
    catch (err) {
        showToast(err.message);
    }
}
export function openCountriesViz() {
    if (fcState.selectedCountries.length === 0) {
        const def = getDefaultCountryCode();
        if (def)
            fcState.selectedCountries = [def];
    }
    renderSidebar();
    switchView("focus-countries");
    void loadCharts();
}
export function initCountriesViz() {
    onMetadataChange(() => {
        const validCodes = new Set(store.countries.map((c) => c.code));
        fcState.selectedCountries = fcState.selectedCountries.filter((code) => validCodes.has(code));
        if (fcState.type && !(store.summary?.types ?? []).includes(fcState.type)) {
            fcState.type = "";
        }
        if (fcState.tier && !(store.summary?.tiers ?? []).includes(fcState.tier)) {
            fcState.tier = "";
        }
        if (fcState.journal && !store.journals.some((j) => j.abbr === fcState.journal)) {
            fcState.journal = "";
        }
        populateFilters();
        updateResetButtonState();
        renderSidebar();
        if ($("view-focus-countries").classList.contains("active")) {
            void loadCharts();
        }
    });
    $("fc-clear-selection").addEventListener("click", () => {
        const def = getDefaultCountryCode();
        if (def) {
            fcState.selectedCountries = [def];
            renderSidebar();
            void loadCharts();
        }
    });
    $("fc-filter-type").addEventListener("change", (e) => {
        fcState.type = e.target.value;
        populateJournalFilter();
        updateResetButtonState();
        void loadCharts();
    });
    $("fc-filter-tier").addEventListener("change", (e) => {
        fcState.tier = e.target.value;
        populateJournalFilter();
        updateResetButtonState();
        void loadCharts();
    });
    $("fc-filter-journal").addEventListener("change", (e) => {
        fcState.journal = e.target.value;
        updateResetButtonState();
        void loadCharts();
    });
    document.querySelectorAll("#fc-range-group .range-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            fcState.range = btn.dataset.range;
            syncRangeButtons();
            void loadCharts();
        });
    });
    $("fc-reset-filters").addEventListener("click", () => {
        fcState.type = "";
        fcState.tier = "";
        fcState.journal = "";
        fcState.range = "all";
        populateFilters();
        syncRangeButtons();
        void loadCharts();
    });
    $("fc-active-chips").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-remove-country]");
        if (!btn || fcState.selectedCountries.length <= 1)
            return;
        const codeToRemove = btn.dataset.removeCountry;
        if (!codeToRemove)
            return;
        fcState.selectedCountries = fcState.selectedCountries.filter((code) => code !== codeToRemove);
        renderSidebar();
        void loadCharts();
    });
    updateResetButtonState();
}
