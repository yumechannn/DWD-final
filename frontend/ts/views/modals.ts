import { api } from "../api.js";
import { refreshMetadata, store } from "../state.js";
import { $, showToast } from "../ui.js";

interface ModalCallbacks {
  onJournalCreated?: (abbr: string) => void;
}

export function openRefModal(kind: "countries" | "journals"): void {
  const modal = $("ref-modal");
  const title = $("ref-modal-title");
  const table = $<HTMLTableElement>("ref-table");
  const thead = table.querySelector("thead")!;
  const tbody = table.querySelector("tbody")!;
  const addCountryBar = $("ref-add-country-bar");
  const addJournalBar = $("ref-add-journal-bar");

  if (kind === "countries") {
    title.textContent = "table for countries";
    addCountryBar.classList.remove("hidden");
    addJournalBar.classList.add("hidden");
    thead.innerHTML = `<tr><th>code</th><th>english</th><th>chinese</th><th class="ref-action-col"></th></tr>`;
    tbody.innerHTML = store.countries
      .map(
        (c) => `<tr>
          <td><strong>${c.code}</strong></td>
          <td>${c.english}</td>
          <td>${c.chinese}</td>
          <td class="ref-action-col">
            <button type="button" class="ref-del-btn" data-delete-country="${c.code}" data-label="${c.english}" title="Delete ${c.english}">&times;</button>
          </td>
        </tr>`
      )
      .join("");
  } else {
    title.textContent = "table for journals";
    addCountryBar.classList.add("hidden");
    addJournalBar.classList.remove("hidden");
    thead.innerHTML = `<tr><th>abbr</th><th>full</th><th>type</th><th>tier</th><th class="ref-action-col"></th></tr>`;
    tbody.innerHTML = store.journals
      .map(
        (j) => `<tr>
          <td><strong>${j.abbr}</strong></td>
          <td>${j.full}</td>
          <td>${j.type}</td>
          <td>${j.tier}</td>
          <td class="ref-action-col">
            <button type="button" class="ref-del-btn" data-delete-journal="${j.abbr}" data-label="${j.full}" title="Delete ${j.abbr}">&times;</button>
          </td>
        </tr>`
      )
      .join("");
  }

  modal.classList.remove("hidden");
}

export function openNewCountryModal(): void {
  $("new-country-modal").classList.remove("hidden");
}

export function openAddYearModal(suggestedYear: number): void {
  const input = $<HTMLInputElement>("ny-year");
  input.value = String(suggestedYear);
  $("add-year-modal").classList.remove("hidden");
  input.focus();
  input.select();
}

export function closeAllModals(): void {
  $("ref-modal").classList.add("hidden");
  $("new-country-modal").classList.add("hidden");
  $("add-year-modal").classList.add("hidden");
}

export function initModals(callbacks: ModalCallbacks = {}): void {
  document.querySelectorAll<HTMLElement>("[data-open-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.openModal as "countries" | "journals";
      openRefModal(kind);
    });
  });

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeAllModals);
  });

  // 獨立彈窗：新增國家表單（Add / Modify Data 頁的 + New Country）
  $("new-country-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api.addCountry({
        code: $<HTMLInputElement>("nc-code").value,
        english: $<HTMLInputElement>("nc-english").value,
        chinese: $<HTMLInputElement>("nc-chinese").value,
      });
      await refreshMetadata();
      ($("new-country-form") as HTMLFormElement).reset();
      closeAllModals();
      showToast("Country added successfully!");
    } catch (err) {
      showToast((err as Error).message);
    }
  });

  // 獨立彈窗：新增特定年份表單
  $("add-year-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const year = Number($<HTMLInputElement>("ny-year").value);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      showToast("Please enter a valid year between 1900 and 2100.");
      return;
    }

    try {
      await api.addYear(year);
      await refreshMetadata();
      closeAllModals();
      showToast(`Added year ${year}!`);
    } catch (err) {
      showToast((err as Error).message);
    }
  });

  // table for countries 頂部快速新增
  $("btn-submit-country").addEventListener("click", async () => {
    const codeInput = $<HTMLInputElement>("new-c-code");
    const englishInput = $<HTMLInputElement>("new-c-english");
    const chineseInput = $<HTMLInputElement>("new-c-chinese");

    try {
      const created = await api.addCountry({
        code: codeInput.value,
        english: englishInput.value,
        chinese: chineseInput.value,
      });
      await refreshMetadata();
      codeInput.value = "";
      englishInput.value = "";
      chineseInput.value = "";
      openRefModal("countries");
      showToast(`Added country ${created.english} (${created.code})!`);
    } catch (err) {
      showToast((err as Error).message);
    }
  });

  // table for journals 頂部快速新增
  $("btn-submit-journal").addEventListener("click", async () => {
    const abbrInput = $<HTMLInputElement>("new-j-abbr");
    const fullInput = $<HTMLInputElement>("new-j-full");
    const typeInput = $<HTMLInputElement>("new-j-type");
    const tierInput = $<HTMLInputElement>("new-j-tier");

    try {
      const created = await api.addJournal({
        abbr: abbrInput.value,
        full: fullInput.value,
        type: typeInput.value,
        tier: tierInput.value,
      });
      callbacks.onJournalCreated?.(created.abbr);
      await refreshMetadata();
      abbrInput.value = "";
      fullInput.value = "";
      typeInput.value = "";
      tierInput.value = "";
      openRefModal("journals");
      showToast(`Added journal ${created.abbr}!`);
    } catch (err) {
      showToast((err as Error).message);
    }
  });

  // table 內部刪除事件委派（國家與期刊共用）
  $("ref-table").addEventListener("click", async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".ref-del-btn");
    if (!btn) return;

    const countryCode = btn.dataset.deleteCountry;
    if (countryCode) {
      const label = btn.dataset.label || countryCode;
      const confirmed = window.confirm(
        `Are you sure you want to delete ${label} (${countryCode})?\nThis will permanently remove all historical journal statistics for this country.`
      );
      if (!confirmed) return;

      try {
        await api.deleteCountry(countryCode);
        await refreshMetadata();
        openRefModal("countries");
        showToast(`Deleted ${label} (${countryCode}).`);
      } catch (err) {
        showToast((err as Error).message);
      }
      return;
    }

    const journalAbbr = btn.dataset.deleteJournal;
    if (journalAbbr) {
      const label = btn.dataset.label || journalAbbr;
      const confirmed = window.confirm(
        `Are you sure you want to delete journal ${journalAbbr} (${label})?\nThis will permanently remove all historical statistics for this journal.`
      );
      if (!confirmed) return;

      try {
        await api.deleteJournal(journalAbbr);
        await refreshMetadata();
        openRefModal("journals");
        showToast(`Deleted journal ${journalAbbr}.`);
      } catch (err) {
        showToast((err as Error).message);
      }
    }
  });
}