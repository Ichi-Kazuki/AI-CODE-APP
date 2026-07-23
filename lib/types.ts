export type GarmentType = "top" | "bottom";
export type SleeveType = "short" | "long" | "none";
export type Condition = "auto" | "short" | "long" | "long_sleeve_shirt";
export type Season = "spring" | "summer" | "autumn" | "winter";

export interface Garment {
  id: string;
  name: string;
  type: GarmentType;
  category: string;
  sleeveType: SleeveType;
  primaryColor: string;
  secondaryColor: string | null;
  pattern: string;
  material: string | null;
  thickness: string;
  silhouette: string;
  fit: string;
  season: string[];
  styleTags: string[];
  formality: string;
  temperatureMin: number | null;
  temperatureMax: number | null;
  rainSuitability: number | null;
  groupCode: string | null;
  imageUrl: string | null;
  available: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GarmentInput {
  id?: string;
  name: string;
  type: GarmentType;
  category: string;
  sleeveType: SleeveType;
  primaryColor: string;
  secondaryColor?: string | null;
  pattern?: string;
  material?: string | null;
  thickness?: string;
  silhouette?: string;
  fit?: string;
  season?: string[];
  styleTags?: string[];
  formality?: string;
  temperatureMin?: number | null;
  temperatureMax?: number | null;
  rainSuitability?: number | null;
  groupCode?: string | null;
  imageUrl?: string | null;
  available?: boolean;
  notes?: string | null;
}

export interface OutfitHistory {
  id: string;
  date: string;
  topId: string;
  bottomId: string;
  context: Condition;
  weatherSnapshot: string | null;
  temperatureHigh: number | null;
  temperatureLow: number | null;
  humidity: number | null;
  recommendationRank: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  id: string;
  locationName: string;
  admin1: string | null;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocationCandidate {
  id: number;
  name: string;
  admin1: string | null;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface WeatherSnapshot {
  locationName: string;
  observedAt: string;
  weatherCode: number;
  weatherLabel: string;
  currentTemperature: number;
  maxTemperature: number;
  minTemperature: number;
  humidity: number;
  currentPrecipitation: number;
  precipitationSum: number;
  precipitationProbability: number | null;
}

export interface RecommendationBreakdown {
  compatibility: number;
  silhouette: number;
  color: number;
  weather: number;
  style: number;
  tpo: number;
  rotation: number;
  colorRepeatPenalty: number;
}

export interface Recommendation {
  garment: Garment;
  rank: number;
  score: number;
  reason: string;
  breakdown: RecommendationBreakdown;
  exceptionReason: string | null;
  lastWornDate: string | null;
}

export interface RecommendationResult {
  recommendations: Recommendation[];
  notices: string[];
  yesterday: OutfitHistory | null;
  weather: WeatherSnapshot | null;
  weatherWarning: string | null;
}
