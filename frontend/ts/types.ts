export interface Country {
  code: string;
  english: string;
  chinese: string;
}

export interface Journal {
  abbr: string;
  full: string;
  type: string;
  tier: string;
}

export interface RecordEntry {
  country: string;
  journal: string;
  year: number;
  count: number;
}

export interface SummaryResponse {
  total_countries: number;
  total_journals: number;
  active_journals: string[];
  years: number[];
  types: string[];
  tiers: string[];
}

export interface CountrySeries {
  code: string;
  name: string;
  values: number[];
  total: number;
  growth_rate: number;
  trend_slope?: number;
}

export interface PieSlice {
  label: string;
  value: number;
}

export interface CountryAnalyticsResponse {
  years: number[];
  series: CountrySeries[];
  pie: PieSlice[];
  metrics: {
    mode: "single" | "multiple";
    total_volume?: number;
    growth_rate?: number;
    trend_slope?: number;
    most_contribute?: string;
    best_growth?: string;
  };
}

export interface JournalAnalyticsResponse {
  total_volume: number;
  pie: PieSlice[];
  bar: {
    years: number[];
    segments: { label: string; values: number[] }[];
  };
  top_contributors: {
    code: string;
    name: string;
    volume: number;
    share: number;
  }[];
  available_years: number[];
}