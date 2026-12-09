import {
  Country,
  CountryAnalyticsResponse,
  Journal,
  JournalAnalyticsResponse,
  RecordEntry,
  SummaryResponse,
} from "./types.js";

const API_BASE = "http://127.0.0.1:8000/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload.error || `HTTP ${res.status}`);
  }
  return payload as T;
}

export const api = {
  getSummary: () => request<SummaryResponse>("/summary"),
  getCountries: () => request<Country[]>("/countries"),
  addCountry: (country: Country) =>
    request<Country>("/countries", { method: "POST", body: JSON.stringify(country) }),
  deleteCountry: (code: string) =>
    request<{ status: string; deleted_country: string; removed_records: number }>(
      `/countries/${encodeURIComponent(code)}`,
      { method: "DELETE" }
    ),

  getJournals: () => request<Journal[]>("/journals"),
  addJournal: (journal: Journal) =>
    request<Journal>("/journals", { method: "POST", body: JSON.stringify(journal) }),
  deleteJournal: (abbr: string) =>
    request<{ status: string; deleted_journal: string; removed_records: number }>(
      `/journals/${encodeURIComponent(abbr)}`,
      { method: "DELETE" }
    ),

  getCountryRecords: (countryCode: string) =>
    request<RecordEntry[]>(`/records?country=${encodeURIComponent(countryCode)}`),

  saveCountryRecords: (country: string, entries: Omit<RecordEntry, "country">[]) =>
    request<{ status: string; updated: number }>("/records/bulk", {
      method: "PUT",
      body: JSON.stringify({ country, entries }),
    }),

  getCountryAnalytics: (params: {
    countries: string[];
    range: string;
    type: string;
    tier: string;
    journal: string;
  }) => {
    const q = new URLSearchParams({
      countries: params.countries.join(","),
      range: params.range,
      type: params.type,
      tier: params.tier,
      journal: params.journal,
    });
    return request<CountryAnalyticsResponse>(`/analytics/countries?${q.toString()}`);
  },

  getJournalAnalytics: (params: {
    mode: "journal" | "type" | "tier";
    target: string;
    range: string;
    year: string;
  }) => {
    const q = new URLSearchParams({
      mode: params.mode,
      target: params.target,
      range: params.range,
      year: params.year,
    });
    return request<JournalAnalyticsResponse>(`/analytics/journals?${q.toString()}`);
  },

  addYear: (year: number) =>
    request<{ year: number }>("/years", {
      method: "POST",
      body: JSON.stringify({ year }),
    }),

  deleteYear: (year: number) =>
    request<{ status: string; deleted_year: number; removed_records: number }>(
      `/years/${encodeURIComponent(String(year))}`,
      { method: "DELETE" }
    ),
};