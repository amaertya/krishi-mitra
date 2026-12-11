export type LanguageCode = 'en' | 'kn' | 'hi';

export type AppPage =
  | 'landing'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'advisor'
  | 'mandi'
  | 'market-compare'
  | 'profit-calculator'
  | 'weather'
  | 'crops'
  | 'harvest-planner'
  | 'equipment'
  | 'storage'
  | 'bookings'
  | 'map'
  | 'notifications'
  | 'my-farm'
  | 'profile'
  | 'admin';

export interface User {
  id: number;
  full_name: string;
  contact: string;
  role: 'farmer' | 'admin';
  preferred_language: LanguageCode;
  state: string;
  district: string;
  village: string;
  pin_code: string;
  primary_crops: string[];
  farm_size: number | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  updated_at: string;
}

export interface WeatherCurrent {
  temperature: number;
  humidity: number;
  precipitation: number;
  rain: number;
  rainProbability: number;
  windSpeed: number;
  weatherCode: number;
  condition: string;
  time: string;
}

export interface WeatherForecastDay {
  date: string;
  weatherCode: number;
  condition: string;
  tempMin: number;
  tempMax: number;
  rainProbability: number;
  precipitationSum: number;
  windMax: number;
}

export interface WeatherResponse {
  available: boolean;
  isLive?: boolean;
  location: { label: string; latitude: number; longitude: number };
  source: string;
  fetchedAt: string;
  forecastPeriod?: { start: string; end: string } | null;
  warning?: string | null;
  error?: string;
  current: WeatherCurrent | null;
  forecast: WeatherForecastDay[];
  insights: string[];
  spoilageRisk: {
    crop: string;
    level: 'Low' | 'Moderate' | 'High';
    cropStage?: string;
    harvestingStatus?: string;
    storageCondition?: string;
    factors?: string[];
    assumptions?: string;
    reason: string;
    disclaimer: string;
  } | null;
  alerts: Array<{
    alertType: string;
    severity: 'low' | 'moderate' | 'high';
    expectedDate: string;
    reason: string;
    recommendedAction: string;
  }>;
}

export interface MandiPriceRecord {
  id: number;
  commodity: string;
  market_id: number | null;
  market_name: string;
  state: string;
  district: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  unit: string;
  arrival_date: string;
  source: string;
  is_sample: number;
  fetched_at: string;
  latitude?: number;
  longitude?: number;
  distanceKm?: number | null;
}

export interface MarketRecord {
  id: number;
  name: string;
  apmc_code: string;
  state: string;
  district: string;
  latitude: number;
  longitude: number;
  market_type: string;
}

export interface CropCatalogItem {
  id: number;
  name: string;
  category: string;
  perishability: 'high' | 'medium' | 'low';
  ideal_temp_min: number;
  ideal_temp_max: number;
  ideal_humidity_max: number;
  typical_days_to_harvest: number;
  monitoring_notes: string;
}

export interface FarmerCrop {
  id: number;
  user_id: number;
  crop_id: number | null;
  crop_name: string;
  variety: string;
  sowing_date: string;
  expected_harvest_date: string;
  cultivated_area: number;
  area_unit: string;
  location: string;
  crop_stage: string;
  notes: string;
  perishability?: string;
  monitoring_notes?: string;
}

export interface HarvestReminder {
  id: number;
  farmer_crop_id: number;
  crop_name: string;
  variety: string;
  expected_harvest_date: string;
  reminder_date: string;
  note: string;
  is_completed: number;
}

export interface EquipmentListing {
  id: number;
  owner_id: number;
  owner_name?: string;
  title: string;
  category: string;
  description: string;
  image_url: string;
  rental_price: number;
  pricing_unit: string;
  village: string;
  district: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  availability: 'available' | 'booked' | 'unavailable';
  owner_contact: string;
  distanceKm?: number | null;
  created_at: string;
}

export interface StorageListing {
  id: number;
  owner_id: number;
  owner_name?: string;
  title: string;
  category: string;
  description: string;
  image_url: string;
  rental_price: number;
  pricing_unit: string;
  capacity_quintals: number;
  village: string;
  district: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  availability: 'available' | 'full' | 'unavailable';
  owner_contact: string;
  distanceKm?: number | null;
  created_at: string;
}

export interface BookingRecord {
  id: number;
  listing_type: 'equipment' | 'storage';
  listing_id: number;
  listing_title?: string;
  requester_id: number;
  requester_name?: string;
  requester_contact?: string;
  owner_id: number;
  owner_name?: string;
  owner_contact?: string;
  start_date: string;
  end_date: string;
  duration_units: number;
  total_estimate: number;
  notes: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed';
  created_at: string;
}

export interface NotificationRecord {
  id: number;
  category: string;
  title: string;
  message: string;
  severity: string;
  target_page: string;
  is_read: number;
  is_dismissed: number;
  created_at: string;
}

export interface StructuredAdvice {
  recommendation: string;
  whyRecommendation: string;
  weatherInformation: string;
  marketInformation: string;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Info';
  suggestedNextAction: string;
  warnings: string[];
  dataGroundingNotes: string[];
}

export interface AdvisorResponse {
  language: LanguageCode;
  intent: string;
  cropsDetected: string[];
  location: string;
  advice: StructuredAdvice;
  sources: string[];
  dataFreshness: string;
  modelUsed: string;
  lastUpdated: string;
}

export type AdvisorIntent =
  | 'greeting'
  | 'general_conversation'
  | 'context_clarification'
  | 'agricultural_question'
  | 'mandi_market'
  | 'weather_query'
  | 'profit_calculation'
  | 'equipment_storage'
  | 'ambiguous_followup';

export type AdvisorCard =
  | {
      type: 'weather';
      title: string;
      location: string;
      isLive: boolean;
      source: string;
      current: WeatherCurrent | null;
      forecast: WeatherForecastDay[];
      spoilageRisk?: WeatherResponse['spoilageRisk'];
      alerts?: WeatherResponse['alerts'];
    }
  | {
      type: 'mandi';
      title: string;
      commodity: string;
      isLive: boolean;
      source: string;
      transparencyNote: string;
      markets: Array<{
        marketName: string;
        district: string;
        state: string;
        modalPrice: number;
        minPrice: number;
        maxPrice: number;
        unit: string;
        arrivalDate: string;
        distanceKm: number | null;
        transportEstimate: number;
        estimatedNetRevenue: number;
        isSample: boolean;
      }>;
      trend?: string;
    }
  | {
      type: 'profit';
      title: string;
      commodity: string;
      quantityQuintals: number;
      sellingPricePerQuintal: number;
      priceSourceNote: string;
      marketName: string;
      grossRevenue: number;
      transportEstimate: number;
      netRevenue: number;
      alternatives?: Array<{
        marketName: string;
        modalPrice: number;
        netRevenue: number;
        distanceKm: number | null;
      }>;
    }
  | {
      type: 'marketplace';
      title: string;
      equipment: Array<{
        id: number;
        title: string;
        category: string;
        rentalPrice: number;
        pricingUnit: string;
        village: string;
        district: string;
        availability: string;
      }>;
      storage: Array<{
        id: number;
        title: string;
        category: string;
        rentalPrice: number;
        pricingUnit: string;
        capacityQuintals: number;
        village: string;
        district: string;
      }>;
    }
  | {
      type: 'harvest_advice';
      title: string;
      crop: string;
      riskLevel: 'Low' | 'Moderate' | 'High' | 'Info';
      summary: string;
      nextAction: string;
      warnings: string[];
    };

export interface ChatMessage {
  id: number | string;
  conversationId?: number | null;
  role: 'user' | 'assistant';
  content: string;
  language: LanguageCode;
  intent?: AdvisorIntent;
  cards?: AdvisorCard[];
  sources?: string[];
  dataFreshness?: string;
  modelUsed?: string;
  createdAt: string;
}

export interface ConversationSummary {
  id: number;
  title: string;
  summary?: string;
  active_crop: string | null;
  active_location: string | null;
  language: LanguageCode;
  last_message_preview?: string;
  message_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationalAdvisorResponse {
  conversationId: number | null;
  conversationTitle: string;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  activeCrop: string | null;
  activeLocation: string | null;
  suggestedFollowUps: string[];
}

