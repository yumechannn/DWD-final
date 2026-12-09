import { api } from "../api.js";
import { drawPieChart, drawStackedBarChart } from "../charts.js";
import { onMetadataChange, store } from "../state.js";
import { $, showToast, switchView } from "../ui.js";

type JournalMode = "journal" | "type" | "tier";

const fjState = {
  mode: "journal" as JournalMode,
  target: "",
  range: "all",
  year: "all",
};

function getTargets(): string[] {
  if (fjState.mode === "journal") return store.journals.map((j) => j.abbr);
  if (fjState.mode === "type") return store.summary?.types ?? [];
  return store.summary?.tiers ?? [];
}

function renderSidebar(): void {
  const targets = getTargets();
  if (!targets.includes(fjState.target)) {
    fjState.target = targets[0] ?? "";
  }

  const titleMap: Record<JournalMode, string> = {
    journal: "Select Journal",
    type: "Select Type",
    tier: "Select Tier",
  };
  const subtitleMap: Record<JournalMode, string> = {
    journal: "watch a single journal contribution by country",
    type: "watch a type of journal contribution by country",
    tier: "watch a tier of journal contribution by country",
  };

  $("fj-sidebar-title").textContent = titleMap[fjState.mode];
  $("fj-subtitle").textContent = subtitleMap[fjState.mode];

  const list = $("fj-target-list");
  list.innerHTML = "";
  targets.forEach((t) => {
    const btn = document.createElement("button");
    btn.className = `sidebar-item ${fjState.target === t ? "active" : ""}`;
    btn.textContent = t;
    btn.addEventListener("click", () => {
      fjState.target = t;
      renderSidebar();
      void loadCharts();
    });
    list.appendChild(btn);
  });
}

async function loadCharts(): Promise<void> {
  if (!fjState.target) return;

  try {
    const res = await api.getJournalAnalytics({
      mode: fjState.mode,
      target: fjState.target,
      range: fjState.range,
      year: fjState.year,
    });

    const yearSel = $<HTMLSelectElement>("fj-year-select");
    const prevYear = fjState.year;
    yearSel.innerHTML =
      `<option value="all">select year (All)</option>` +
      res.available_years
        .slice()
        .reverse()
        .map((y) => `<option value="${y}">${y}</option>`)
        .join("");
    yearSel.value =
      prevYear === "all" || res.available_years.includes(Number(prevYear)) ? prevYear : "all";

    $("fj-total-volume").textContent = String(res.total_volume);

    drawPieChart($<HTMLCanvasElement>("fj-pie-canvas"), res.pie);
    drawStackedBarChart($<HTMLCanvasElement>("fj-bar-canvas"), res.bar.years, res.bar.segments);

    const grid = $("fj-top-grid");
    const items = res.top_contributors;
    grid.innerHTML = Array.from({ length: 6 }, (_, i) => {
      const item = items[i];
      if (!item) return `<div class="contrib-cell">-</div>`;
      return `<div class="contrib-cell"><strong>${item.name}</strong>${item.volume} (${item.share}%)</div>`;
    }).join("");
  } catch (err) {
    showToast((err as Error).message);
  }
}

export function openJournalsViz(): void {
  renderSidebar();
  switchView("focus-journals");
  void loadCharts();
}

export function initJournalsViz(): void {
  onMetadataChange(() => {
    renderSidebar();
    if ($("view-focus-journals").classList.contains("active")) {
      void loadCharts();
    }
  });

  document.querySelectorAll<HTMLButtonElement>("#fj-mode-group .mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll("#fj-mode-group .mode-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      fjState.mode = btn.dataset.mode as JournalMode;
      fjState.target = "";
      fjState.year = "all";
      renderSidebar();
      void loadCharts();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("#fj-range-group .range-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll("#fj-range-group .range-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      fjState.range = btn.dataset.range!;
      fjState.year = "all";
      void loadCharts();
    });
  });

  $("fj-year-select").addEventListener("change", (e) => {
    fjState.year = (e.target as HTMLSelectElement).value;
    void loadCharts();
  });
}