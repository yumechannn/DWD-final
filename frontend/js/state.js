import { api } from "./api.js";
export const store = {
    summary: null,
    countries: [],
    journals: [],
};
const listeners = [];
export function onMetadataChange(listener) {
    listeners.push(listener);
}
export async function refreshMetadata() {
    const [summary, countries, journals] = await Promise.all([
        api.getSummary(),
        api.getCountries(),
        api.getJournals(),
    ]);
    store.summary = summary;
    store.countries = countries;
    store.journals = journals;
    listeners.forEach((fn) => fn());
}
