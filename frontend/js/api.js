const API_BASE = "http://127.0.0.1:8000/api";
async function request(path, options) {
    const res = await fetch(`${API_BASE}${path}`, {
        headers: { "Content-Type": "application/json" },
        ...options,
    });
    const payload = await res.json();
    if (!res.ok) {
        throw new Error(payload.error || `HTTP ${res.status}`);
    }
    return payload;
}
export const api = {
    getSummary: () => request("/summary"),
    getCountries: () => request("/countries"),
    addCountry: (country) => request("/countries", { method: "POST", body: JSON.stringify(country) }),
    deleteCountry: (code) => request(`/countries/${encodeURIComponent(code)}`, { method: "DELETE" }),
    getJournals: () => request("/journals"),
    addJournal: (journal) => request("/journals", { method: "POST", body: JSON.stringify(journal) }),
    deleteJournal: (abbr) => request(`/journals/${encodeURIComponent(abbr)}`, { method: "DELETE" }),
    getCountryRecords: (countryCode) => request(`/records?country=${encodeURIComponent(countryCode)}`),
    saveCountryRecords: (country, entries) => request("/records/bulk", {
        method: "PUT",
        body: JSON.stringify({ country, entries }),
    }),
    getCountryAnalytics: (params) => {
        const q = new URLSearchParams({
            countries: params.countries.join(","),
            range: params.range,
            type: params.type,
            tier: params.tier,
            journal: params.journal,
        });
        return request(`/analytics/countries?${q.toString()}`);
    },
    getJournalAnalytics: (params) => {
        const q = new URLSearchParams({
            mode: params.mode,
            target: params.target,
            range: params.range,
            year: params.year,
        });
        return request(`/analytics/journals?${q.toString()}`);
    },
    addYear: (year) => request("/years", {
        method: "POST",
        body: JSON.stringify({ year }),
    }),
    deleteYear: (year) => request(`/years/${encodeURIComponent(String(year))}`, { method: "DELETE" }),
};
