import { api } from "../api.js";
import { navigate } from "../router.js";
import { onMetadataChange, refreshMetadata, store } from "../state.js";
import { Country, Journal } from "../types.js";
import { $, showToast, switchView } from "../ui.js";

interface EditorCallbacks {
  onOpenNewCountry: () => void;
  onOpenAddYear: (suggestedYear: number) => void;
}

interface FilterOption {
  key: string;
  label: string;
}

const CORE_JOURNALS = ["TALG", "Algorithmica", "IANDC", "JCSS", "JACM", "SICOMP"];

const editorState = {
  editingCountry: null as Country | null,
  matrixYears: [] as number[],
  activeFilter: "core",
  originalValueMap: new Map<string, number>(),
  draftValueMap: new Map<string, number>(),
};

export function includeJournalInMatrix(_abbr: string): void {
  editorState.activeFilter = "all";
}

function getOrderedJournals(): Journal[] {
  const coreRank = new Map<string, number>(
    CORE_JOURNALS.map((abbr, index) => [abbr.toLowerCase(), index])
  );

  const coreList: Journal[] = [];
  const otherList: Journal[] = [];

  for (const journal of store.journals) {
    if (coreRank.has(journal.abbr.toLowerCase())) {
      coreList.push(journal);
    } else {
      otherList.push(journal);
    }
  }

  coreList.sort(
    (a, b) =>
      (coreRank.get(a.abbr.toLowerCase()) ?? 99) -
      (coreRank.get(b.abbr.toLowerCase()) ?? 99)
  );

  otherList.sort((a, b) => {
    const tierCmp = a.tier.localeCompare(b.tier, undefined, {
      numeric: true,
      sensitivity: "base",
    });
    if (tierCmp !== 0) return tierCmp;
    return a.abbr.localeCompare(b.abbr, undefined, { sensitivity: "base" });
  });

  return [...coreList, ...otherList];
}

function getFilteredJournals(ordered: Journal[]): Journal[] {
  const coreSet = new Set(CORE_JOURNALS.map((abbr) => abbr.toLowerCase()));
  const filter = editorState.activeFilter;

  if (filter === "core") {
    return ordered.filter((j) => coreSet.has(j.abbr.toLowerCase()));
  }
  if (filter.startsWith("tier:")) {
    const tier = filter.slice(5);
    return ordered.filter((j) => j.tier === tier);
  }
  return ordered;
}

function buildFilterOptions(ordered: Journal[]): FilterOption[] {
  const tiers = Array.from(new Set(ordered.map((j) => j.tier))).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
  );

  const options: FilterOption[] = [
    { key: "core", label: `Core ${CORE_JOURNALS.length}` },
  ];

  tiers.forEach((tier) => {
    const count = ordered.filter((j) => j.tier === tier).length;
    options.push({ key: `tier:${tier}`, label: `Tier ${tier} (${count})` });
  });

  options.push({ key: "all", label: `All (${ordered.length})` });
  return options;
}

function syncInputsToDraft(): void {
  const inputs = document.querySelectorAll<HTMLInputElement>("#matrix-table .matrix-input");
  inputs.forEach((inp) => {
    const key = `${inp.dataset.year}_${inp.dataset.journal}`;
    editorState.draftValueMap.set(key, Math.max(0, Number(inp.value) || 0));
  });
}

function countUnsavedChanges(): number {
  let diff = 0;
  editorState.draftValueMap.forEach((val, key) => {
    if (val !== (editorState.originalValueMap.get(key) ?? 0)) {
      diff += 1;
    }
  });
  return diff;
}

function updateCountInfo(visibleCount: number, totalCount: number): void {
  const unsaved = countUnsavedChanges();
  const baseText = `Showing ${visibleCount} / ${totalCount} journals`;
  $("matrix-count-info").textContent =
    unsaved > 0 ? `${baseText} · ${unsaved} unsaved change(s)` : baseText;
}

function renderFilterBar(ordered: Journal[]): void {
  const group = $("matrix-filter-group");
  const options = buildFilterOptions(ordered);

  if (!options.some((opt) => opt.key === editorState.activeFilter)) {
    editorState.activeFilter = "core";
  }

  group.innerHTML = "";
  options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `mode-btn ${editorState.activeFilter === opt.key ? "active" : ""}`;
    btn.textContent = opt.label;
    btn.addEventListener("click", () => {
      if (editorState.activeFilter === opt.key) return;
      syncInputsToDraft();
      editorState.activeFilter = opt.key;
      renderMatrixTable();
    });
    group.appendChild(btn);
  });
}

async function deleteCountryCard(country: Country): Promise<void> {
  const confirmed = window.confirm(
    `Are you sure you want to delete ${country.english} (${country.code})?\nThis will permanently remove all historical journal statistics for this country.`
  );
  if (!confirmed) return;

  try {
    await api.deleteCountry(country.code);
    if (editorState.editingCountry?.code === country.code) {
      editorState.editingCountry = null;
    }
    await refreshMetadata();
    showToast(`Deleted ${country.english} (${country.code}).`);
  } catch (err) {
    showToast((err as Error).message);
  }
}

function renderCountryList(filterText = ""): void {
  const container = $("country-list-container");
  const q = filterText.trim().toLowerCase();
  const filtered = store.countries.filter(
    (c) =>
      c.english.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      c.chinese.includes(q)
  );

  container.innerHTML = "";
  filtered.forEach((country) => {
    const row = document.createElement("div");
    row.className = "country-row";
    row.innerHTML = `
      <div>${country.english}<span class="country-meta">(${country.code} / ${country.chinese})</span></div>
      <div class="country-row-actions">
        <button type="button" class="country-del-btn" title="Delete ${country.english}">&times;</button>
        <span class="country-arrow">&gt;</span>
      </div>
    `;

    row.querySelector<HTMLButtonElement>(".country-del-btn")!.addEventListener("click", (e) => {
      e.stopPropagation();
      void deleteCountryCard(country);
    });

    row.addEventListener("click", () => {
      navigate(`/add/${encodeURIComponent(country.code)}`);
    });
    container.appendChild(row);
  });
}

function renderMatrixTable(): void {
  const table = $<HTMLTableElement>("matrix-table");
  const thead = table.querySelector("thead")!;
  const tbody = table.querySelector("tbody")!;

  const ordered = getOrderedJournals();
  renderFilterBar(ordered);

  const displayJournals = getFilteredJournals(ordered);
  updateCountInfo(displayJournals.length, ordered.length);

  const countryName = editorState.editingCountry?.english ?? "";
  thead.innerHTML = `<tr><th>${countryName}</th>${displayJournals
    .map(
      (j) =>
        `<th title="${j.full} (${j.type})">
          <div class="journal-th">
            <span>${j.abbr}</span>
            <small class="journal-tier-tag">Tier ${j.tier}</small>
          </div>
        </th>`
    )
    .join("")}</tr>`;

  tbody.innerHTML = editorState.matrixYears
    .map((yr) => {
      const cells = displayJournals
        .map((j) => {
          const val = editorState.draftValueMap.get(`${yr}_${j.abbr}`) ?? 0;
          return `<td><input type="number" min="0" class="matrix-input" data-year="${yr}" data-journal="${j.abbr}" value="${val}" /></td>`;
        })
        .join("");
      return `<tr>
        <td>
          <div class="year-cell">
            <span>${yr}</span>
            <button type="button" class="year-del-btn" data-delete-year="${yr}" title="Delete ${yr}">&times;</button>
          </div>
        </td>
        ${cells}
      </tr>`;
    })
    .join("");
}

async function openMatrixEditor(country: Country): Promise<void> {
  editorState.editingCountry = country;
  editorState.activeFilter = "core";
  $("matrix-country-subtitle").textContent = `${country.english} (${country.code})`;

  try {
    const records = await api.getCountryRecords(country.code);
    const originalMap = new Map<string, number>();
    const yearSet = new Set<number>(store.summary?.years ?? []);
    records.forEach((r) => {
      yearSet.add(r.year);
      originalMap.set(`${r.year}_${r.journal}`, r.count);
    });

    editorState.originalValueMap = originalMap;
    editorState.draftValueMap = new Map(originalMap);
    editorState.matrixYears = Array.from(yearSet).sort((a, b) => b - a);

    renderMatrixTable();
    switchView("add-matrix");
  } catch (err) {
    showToast((err as Error).message);
  }
}

async function deleteYearRow(year: number): Promise<void> {
  const confirmed = window.confirm(
    `Are you sure you want to delete the year ${year}?\nThis will permanently remove all statistics across all countries and journals for ${year}.`
  );
  if (!confirmed) return;

  syncInputsToDraft();
  try {
    await api.deleteYear(year);
    Array.from(editorState.originalValueMap.keys()).forEach((key) => {
      if (key.startsWith(`${year}_`)) editorState.originalValueMap.delete(key);
    });
    Array.from(editorState.draftValueMap.keys()).forEach((key) => {
      if (key.startsWith(`${year}_`)) editorState.draftValueMap.delete(key);
    });
    await refreshMetadata();
    showToast(`Deleted statistics for ${year}.`);
  } catch (err) {
    showToast((err as Error).message);
  }
}

async function saveMatrixChanges(): Promise<void> {
  if (!editorState.editingCountry) return;
  syncInputsToDraft();

  const changedEntries: { year: number; journal: string; count: number }[] = [];
  editorState.draftValueMap.forEach((count, key) => {
    const prev = editorState.originalValueMap.get(key) ?? 0;
    if (count !== prev) {
      const splitIdx = key.indexOf("_");
      const year = Number(key.slice(0, splitIdx));
      const journal = key.slice(splitIdx + 1);
      changedEntries.push({ year, journal, count });
    }
  });

  if (changedEntries.length === 0) {
    showToast("No changes to save.");
    return;
  }

  try {
    await api.saveCountryRecords(editorState.editingCountry.code, changedEntries);
    editorState.originalValueMap = new Map(editorState.draftValueMap);
    await refreshMetadata();
    showToast(
      `Updated ${changedEntries.length} record(s) for ${editorState.editingCountry.english}.`
    );
  } catch (err) {
    showToast((err as Error).message);
  }
}

export function openEditorList(): void {
  const searchVal = $<HTMLInputElement>("country-search").value;
  renderCountryList(searchVal);
  switchView("add-list");
}

export async function openMatrixEditorByCode(code: string): Promise<void> {
  const country = store.countries.find(
    (c) => c.code.toUpperCase() === code.toUpperCase()
  );
  if (!country) {
    showToast(`Country code not found: ${code}`);
    navigate("/add", true);
    return;
  }
  await openMatrixEditor(country);
}

export function initEditor(callbacks: EditorCallbacks): void {
  onMetadataChange(() => {
    if (!store.summary) return;
    $("add-total-countries").textContent = String(store.summary.total_countries);
    const searchVal = $<HTMLInputElement>("country-search").value;
    renderCountryList(searchVal);
    if (editorState.editingCountry) {
      editorState.matrixYears = [...store.summary.years].sort((a, b) => b - a);
      renderMatrixTable();
    }
  });

  $("country-search").addEventListener("input", (e) => {
    renderCountryList((e.target as HTMLInputElement).value);
  });
  $("btn-open-new-country").addEventListener("click", callbacks.onOpenNewCountry);

  $("btn-add-year").addEventListener("click", () => {
    syncInputsToDraft();
    const suggestedYear =
      editorState.matrixYears.length > 0
        ? Math.max(...editorState.matrixYears) + 1
        : new Date().getFullYear();
    callbacks.onOpenAddYear(suggestedYear);
  });

  $("btn-save-matrix").addEventListener("click", () => void saveMatrixChanges());

  $("matrix-table").addEventListener("input", () => {
    syncInputsToDraft();
    const ordered = getOrderedJournals();
    const visible = getFilteredJournals(ordered);
    updateCountInfo(visible.length, ordered.length);
  });

  $("matrix-table").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-delete-year]");
    if (!btn) return;
    const year = Number(btn.dataset.deleteYear);
    if (year > 0) {
      void deleteYearRow(year);
    }
  });
}