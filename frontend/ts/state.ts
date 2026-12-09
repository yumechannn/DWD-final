import { api } from "./api.js";
import { Country, Journal, SummaryResponse } from "./types.js";

type MetadataListener = () => void;

export const store = {
  summary: null as SummaryResponse | null,
  countries: [] as Country[],
  journals: [] as Journal[],
};

const listeners: MetadataListener[] = [];

export function onMetadataChange(listener: MetadataListener): void {
  listeners.push(listener);
}

export async function refreshMetadata(): Promise<void> {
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