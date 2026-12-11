import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { db } from '../db.ts';
import { geocodeLocation, getWeatherForLocation } from './weatherService.ts';
import { compareMarketsForCommodity, getPriceTrends } from './mandiService.ts';
import type {
  AdvisorCard,
  AdvisorIntent,
  ChatMessage,
  ConversationalAdvisorResponse,
  LanguageCode,
} from '../../types.ts';

const CROP_ALIASES: Record<string, string[]> = {
  Tomato: ['tomato', 'tomatoes', 'ಟೊಮೇಟೊ', 'ಟೊಮೆಟೊ', 'टमाटर'],
  Onion: ['onion', 'onions', 'ಈರುಳ್ಳಿ', 'प्याज', 'प्याज़'],
  Potato: ['potato', 'potatoes', 'ಆಲೂಗಡ್ಡೆ', 'आलू'],
  Ragi: ['ragi', 'millet', 'finger millet', 'ರಾಗಿ', 'रागी'],
  Maize: ['maize', 'corn', 'ಮೆಕ್ಕೆಜೋಳ', 'मक्का'],
  Paddy: ['paddy', 'rice', 'ಭತ್ತ', 'ಅಕ್ಕಿ', 'धान', 'चावल'],
  Groundnut: ['groundnut', 'peanut', 'peanuts', 'ಶೇಂಗಾ', 'ಕಡಲೆಕಾಯಿ', 'मूंगफली'],
  Chilli: ['chilli', 'chillies', 'chili', 'ಮೆಣಸಿನಕಾಯಿ', 'मिर्च'],
  Cotton: ['cotton', 'ಹತ್ತಿ', 'कपास'],
  'Tur Dal': ['tur', 'toor', 'pigeon pea', 'tur dal', 'ತೊಗರಿ', 'अरहर', 'तूर'],
  Sugarcane: ['sugarcane', 'ಕಬ್ಬು', 'गन्ना'],
  Banana: ['banana', 'ಬಾಳೆಹಣ್ಣು', 'केला'],
  Mango: ['mango', 'ಮಾವಿನಹಣ್ಣು', 'आम'],
};

const KNOWN_LOCATION_LABELS: Record<string, string> = {
  kolar: 'Kolar, Karnataka',
  'ಕೋಲಾರ': 'Kolar, Karnataka',
  'कोलार': 'Kolar, Karnataka',
  bengaluru: 'Bengaluru, Karnataka',
  bangalore: 'Bengaluru, Karnataka',
  'ಬೆಂಗಳೂರು': 'Bengaluru, Karnataka',
  'बेंगलुरु': 'Bengaluru, Karnataka',
  yeshwanthpur: 'Yeshwanthpur, Bengaluru, Karnataka',
  mysuru: 'Mysuru, Karnataka',
  mysore: 'Mysuru, Karnataka',
  'ಮೈಸೂರು': 'Mysuru, Karnataka',
  mandya: 'Mandya, Karnataka',
  'ಮಂಡ್ಯ': 'Mandya, Karnataka',
  hubballi: 'Hubballi, Karnataka',
  hubli: 'Hubballi, Karnataka',
  belagavi: 'Belagavi, Karnataka',
  belgaum: 'Belagavi, Karnataka',
  hassan: 'Hassan, Karnataka',
  davangere: 'Davangere, Karnataka',
  chikkaballapur: 'Chikkaballapur, Karnataka',
  chickballapur: 'Chikkaballapur, Karnataka',
  malur: 'Malur, Kolar, Karnataka',
  chintamani: 'Chintamani, Karnataka',
  tumakuru: 'Tumakuru, Karnataka',
  tumkur: 'Tumakuru, Karnataka',
  nashik: 'Nashik, Maharashtra',
  'नाशिक': 'Nashik, Maharashtra',
  lasalgaon: 'Lasalgaon, Nashik, Maharashtra',
  pune: 'Pune, Maharashtra',
  'पुणे': 'Pune, Maharashtra',
  guntur: 'Guntur, Andhra Pradesh',
  indore: 'Indore, Madhya Pradesh',
  delhi: 'New Delhi, Delhi',
};

export interface ClientHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
  intent?: AdvisorIntent;
}

interface ConversationMemory {
  activeCrop: string | null;
  activeLocation: string | null;
  activeQuantityQuintals: number | null;
  activePricePerQuintal: number | null;
  lastAssistantAskedLocation: boolean;
  lastAssistantOfferedBoth: boolean;
  lastIntent: AdvisorIntent | null;
}

export function detectLanguage(text: string, fallback: LanguageCode = 'en'): LanguageCode {
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return fallback;
}

export function extractCrops(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const [crop, aliases] of Object.entries(CROP_ALIASES)) {
    for (const alias of aliases) {
      const isAscii = /^[a-z\s]+$/i.test(alias);
      if (isAscii) {
        const regex = new RegExp(`\\b${alias.replace(/\s+/g, '\\s+')}\\b`, 'i');
        if (regex.test(lower)) {
          found.push(crop);
          break;
        }
      } else if (lower.includes(alias)) {
        found.push(crop);
        break;
      }
    }
  }
  return found;
}

export function extractLocationMention(text: string): string | null {
  const clean = text.trim();
  const lower = clean.toLowerCase();

  for (const [key, label] of Object.entries(KNOWN_LOCATION_LABELS)) {
    const isAscii = /^[a-z\s]+$/i.test(key);
    if (isAscii) {
      if (new RegExp(`\\b${key}\\b`, 'i').test(lower)) return label;
    } else if (lower.includes(key)) {
      return label;
    }
  }

  const pinMatch = clean.match(/\b([1-9]\d{5})\b/);
  if (pinMatch) return pinMatch[1];

  const prepMatch = clean.match(
    /(?:\bin|\bnear|\bat|\bfrom|\baround)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/
  );
  if (prepMatch && prepMatch[1]) {
    const candidate = prepMatch[1].trim();
    const skipWords = new Set(['Next', 'This', 'Today', 'Tomorrow', 'Karnataka', 'India', 'My', 'The']);
    if (!skipWords.has(candidate)) {
      return candidate;
    }
  }

  return null;
}

export function extractQuantityQuintals(text: string): number | null {
  const qtlMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:quintals?|qtls?|qtl|ಕ್ವಿಂಟಾಲ್|ಕ್ವಿಂಟಲ್|क्विंटल)/i);
  if (qtlMatch) return Number(qtlMatch[1]);

  const tonMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:tons?|tonnes?|ಟನ್|टन)/i);
  if (tonMatch) return Number(tonMatch[1]) * 10;

  const kgMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kgs?|kilograms?|ಕೆಜಿ|किलो)/i);
  if (kgMatch) return Number((Number(kgMatch[1]) / 100).toFixed(2));

  return null;
}

export function extractPricePerQuintal(text: string): number | null {
  const explicit = text.match(
    /(?:₹|rs\.?|inr)\s*(\d{3,6})(?:\s*(?:\/|per)\s*(?:qtl|quintal|ಕ್ವಿಂಟಾಲ್|क्विंटल))?/i
  );
  if (explicit) return Number(explicit[1]);

  const perQtl = text.match(/(\d{3,6})\s*(?:\/|per)\s*(?:qtl|quintal|ಕ್ವಿಂಟಾಲ್|क्विंटल)/i);
  if (perQtl) return Number(perQtl[1]);

  return null;
}

function isPureGreetingOrSmallTalk(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .replace(/[!.,?🙏👋🌾😊👍]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return true;

  const hasSubstantiveTopic =
    extractCrops(text).length > 0 ||
    /\b(price|mandi|rate|market|rain|weather|forecast|harvest|tractor|harvester|sprayer|storage|rent|profit|earn|quintal|soil|pest|fertilizer|can you do|help me|krishi mitra)\b/i.test(
      normalized
    ) ||
    /(ಬೆಲೆ|ಮಂಡಿ|ಮಳೆ|ಹವಾಮಾನ|ಕೊಯ್ಲು|ಟ್ರ್ಯಾಕ್ಟರ್|ಬೆಳೆ|ಲಾಭ|भाव|मंडी|बारिश|मौसम|कटाई|ट्रैक्टर|फसल|लाभ)/.test(
      text
    );

  if (hasSubstantiveTopic) return false;

  const greetingPatterns = [
    /^(hi+|hello+|hey+|helo+|hii+|yo+|sup)$/,
    /^(good\s+(morning|afternoon|evening|night)|gm|ge)$/,
    /^(how are you|how do you do|whats up|what's up|how r u)(\s+krishi mitra)?$/,
    /^(namaskara|namaste|vanakkam|ram ram|jai kisan)(\s+krishi mitra)?$/,
    /^(hi+|hello+|hey+|namaskara|namaste)\s+(krishi\s*mitra|sir|friend|bro|there)$/,
    /^(thanks?|thank you|thankyou|ok thanks|got it|great|nice|cool|ok|okay)$/,
    /^(bye|goodbye|see you|take care|good bye)$/,
    /^(ನಮಸ್ಕಾರ|ನಮಸ್ಕಾರ ಕೃಷಿ ಮಿತ್ರ|ಹೇಗಿದ್ದೀರಾ|ಧನ್ಯವಾದ|ಧನ್ಯವಾದಗಳು|ಶುಭೋದಯ|ಸರಿ|ಹೋಗಿ ಬರುತ್ತೇನೆ)$/,
    /^(नमस्ते|नमस्कार|प्रणाम|कैसे हो|कैसे हैं|धन्यवाद|शुक्रिया|ठीक है|अलविदा)$/,
  ];

  return greetingPatterns.some((re) => re.test(normalized));
}

function isGeneralConversation(text: string): boolean {
  const lower = text.toLowerCase().trim();
  const patterns = [
    /\b(what can you do|how can you help|what do you do|who are you|about krishi mitra|tell me about krishi mitra|what are your features)\b/i,
    /\b(explain how mandi prices work|how do mandi prices work|what is mandi|what is agmarknet|what is apmc)\b/i,
    /\b(what languages do you support|can you speak kannada|can you speak hindi)\b/i,
    /\b(explain that again|say that again|repeat that|i didn't understand|can you simplify)\b/i,
    /(ನೀವು ಏನು ಮಾಡಬಹುದು|ಹೇಗೆ ಸಹಾಯ|ಕೃಷಿ ಮಿತ್ರ ಬಗ್ಗೆ|ಮಂಡಿ ಬೆಲೆ ಹೇಗೆ)/,
    /(आप क्या कर सकते हैं|कैसे मदद|कृषि मित्र के बारे में|मंडी भाव कैसे)/,
  ];
  return patterns.some((p) => p.test(lower));
}

function buildConversationMemory(
  history: Array<{ role: string; content: string; intent?: string | null }>,
  savedCrop?: string | null,
  savedLocation?: string | null
): ConversationMemory {
  let activeCrop: string | null = savedCrop || null;
  let activeLocation: string | null = savedLocation || null;
  let activeQuantityQuintals: number | null = null;
  let activePricePerQuintal: number | null = null;
  let lastIntent: AdvisorIntent | null = null;

  for (const turn of history) {
    if (turn.role === 'user') {
      const crops = extractCrops(turn.content);
      if (crops.length > 0) activeCrop = crops[0];

      const loc = extractLocationMention(turn.content);
      if (loc) activeLocation = loc;

      const qty = extractQuantityQuintals(turn.content);
      if (qty !== null) activeQuantityQuintals = qty;

      const price = extractPricePerQuintal(turn.content);
      if (price !== null) activePricePerQuintal = price;
    }
    if (turn.intent) {
      lastIntent = turn.intent as AdvisorIntent;
    }
  }

  const lastAssistant = [...history].reverse().find((h) => h.role === 'assistant');
  const lastContent = (lastAssistant?.content || '').toLowerCase();
  const lastAssistantAskedLocation =
    /(which|where).*(village|district|location|place|area|city)|ನಿಮ್ಮ (ಗ್ರಾಮ|ಜಿಲ್ಲೆ|ಊರು)|किस (गाँव|जिले|स्थान)/.test(
      lastContent
    );
  const lastAssistantOfferedBoth =
    /(check both|weather and .*mandi|weather and available|ಎರಡನ್ನೂ|दोनों)/.test(lastContent);

  return {
    activeCrop,
    activeLocation,
    activeQuantityQuintals,
    activePricePerQuintal,
    lastAssistantAskedLocation,
    lastAssistantOfferedBoth,
    lastIntent,
  };
}

export function classifyConversationalIntent(
  text: string,
  memory: ConversationMemory
): {
  intent: AdvisorIntent;
  cropsInMsg: string[];
  locationInMsg: string | null;
  quantityInMsg: number | null;
  priceInMsg: number | null;
  wantsLiveCheck: boolean;
  isBothConfirmation: boolean;
} {
  const clean = text.trim();
  const lower = clean.toLowerCase();
  const cropsInMsg = extractCrops(clean);
  const locationInMsg = extractLocationMention(clean);
  const quantityInMsg = extractQuantityQuintals(clean);
  const priceInMsg = extractPricePerQuintal(clean);
  const wantsLiveCheck = /\b(live|today'?s live|real-?time|current live|ಲೈವ್|लाइव)\b/i.test(lower);

  if (isPureGreetingOrSmallTalk(clean)) {
    return {
      intent: 'greeting',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  if (isGeneralConversation(clean)) {
    return {
      intent: 'general_conversation',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  // Equipment & storage topic switch
  if (
    /\b(tractor|harvester|sprayer|tiller|rotavator|equipment|machinery|rent|hire|cold storage|godown|warehouse|storage)\b/i.test(
      lower
    ) ||
    /(ಟ್ರ್ಯಾಕ್ಟರ್|ಬಾಡಿಗೆ|ಯಂತ್ರ|ಶೀತಲ|ಸಂಗ್ರಹಣೆ|ट्रैक्टर|किराए|गोदाम|स्टोरेज)/.test(clean)
  ) {
    return {
      intent: 'equipment_storage',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  // Short confirmation to a previous offer ("yes", "check both", etc.)
  const isYesOrBoth =
    /^(yes|yeah|yep|sure|ok|okay|please|both|check both|yes please|do that|show both|ಹೌದು|ಸರಿ|ಎರಡನ್ನೂ|हाँ|जी|दोनों)\b/i.test(
      lower.replace(/[!.,?]+/g, '')
    );
  if (isYesOrBoth && memory.lastAssistantOfferedBoth) {
    return {
      intent: 'ambiguous_followup',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: true,
    };
  }

  // Short location reply when assistant asked where the farm is (e.g., "Kolar.")
  const wordCount = clean.replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/).filter(Boolean).length;
  const hasQuestionWord =
    /\?|\b(what|when|where|which|how|should|will|can|is|compare|check|tell|show|price|rain|weather|harvest|sell|profit)\b/i.test(
      lower
    ) || /(ಯಾವ|ಹೇಗೆ|ಎಲ್ಲಿ|ಬೆಲೆ|ಮಳೆ|ಹವಾಮಾನ|क्या|कब|कहाँ|भाव|बारिश|मौसम)/.test(clean);

  if (
    wordCount <= 4 &&
    !hasQuestionWord &&
    cropsInMsg.length === 0 &&
    (locationInMsg !== null || (memory.lastAssistantAskedLocation && wordCount <= 3))
  ) {
    return {
      intent: 'context_clarification',
      cropsInMsg,
      locationInMsg: locationInMsg || clean.replace(/[.!,?]+$/, ''),
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  // Context statement without an explicit question (e.g., "I grow tomatoes." or "I grow tomatoes in Kolar. They will be ready next week.")
  if (
    cropsInMsg.length > 0 &&
    !hasQuestionWord &&
    quantityInMsg === null &&
    /\b(i grow|we grow|my crop is|i farm|i cultivate|growing|planted|ready next week|ನಾನು.*ಬೆಳೆಯುತ್ತೇನೆ|मैं.*उगाता|मेरी फसल)\b/i.test(
      lower
    )
  ) {
    return {
      intent: 'context_clarification',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  // Profit calculation
  if (
    /\b(profit|earn|earnings|net return|income|revenue|margin|calculate|transport cost|transport expense)\b/i.test(
      lower
    ) ||
    /(ಲಾಭ|ಆದಾಯ|ಖರ್ಚು|लाभ|कमाई|मुनाफा|खर्च)/.test(clean) ||
    (quantityInMsg !== null && !/\b(harvest|rain|weather|storage|tractor)\b/i.test(lower))
  ) {
    return {
      intent: 'profit_calculation',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  // Mandi / Market questions
  if (
    /\b(mandi|mandis|apmc|market|markets|price|prices|rate|rates|modal|compare|sell|selling)\b/i.test(lower) ||
    /(ಬೆಲೆ|ಮಂಡಿ|ಮಾರುಕಟ್ಟೆ|ಮಾರಾಟ|ಹೋಲಿಸಿ|मंडी|भाव|दाम|बेच|बाजार|तुलना)/.test(clean)
  ) {
    return {
      intent: 'mandi_market',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  // Weather questions
  if (
    /\b(rain|rainfall|weather|temperature|humidity|wind|forecast|climate|shower|storm)\b/i.test(lower) ||
    /(ಮಳೆ|ಹವಾಮಾನ|ತಾಪಮಾನ|मौसम|बारिश|तापमान)/.test(clean)
  ) {
    return {
      intent: 'weather_query',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  // Short ambiguous follow-up referring to prior turns
  if (
    wordCount <= 6 &&
    cropsInMsg.length === 0 &&
    /\b(tomorrow|today|wait|recommend|better|that|it|more|details|what about)\b/i.test(lower) &&
    (memory.activeCrop || memory.lastIntent)
  ) {
    return {
      intent: 'ambiguous_followup',
      cropsInMsg,
      locationInMsg,
      quantityInMsg,
      priceInMsg,
      wantsLiveCheck,
      isBothConfirmation: false,
    };
  }

  return {
    intent: 'agricultural_question',
    cropsInMsg,
    locationInMsg,
    quantityInMsg,
    priceInMsg,
    wantsLiveCheck,
    isBothConfirmation: false,
  };
}

function createAutoTitle(
  currentTitle: string,
  userMessage: string,
  intent: AdvisorIntent,
  activeCrop: string | null,
  activeLocation: string | null
): string {
  if (currentTitle && currentTitle !== 'New Conversation' && currentTitle !== 'Greeting') {
    return currentTitle;
  }
  if (intent === 'greeting') {
    return currentTitle === 'New Conversation' ? 'New Conversation' : currentTitle;
  }
  if (intent === 'equipment_storage') return 'Equipment & Storage Rental';
  if (intent === 'weather_query') {
    return activeLocation ? `Weather in ${activeLocation.split(',')[0]}` : 'Local Weather Forecast';
  }
  if (intent === 'mandi_market' && activeCrop) {
    return activeLocation
      ? `${activeCrop} Mandi Prices · ${activeLocation.split(',')[0]}`
      : `${activeCrop} Mandi Prices`;
  }
  if (intent === 'profit_calculation' && activeCrop) {
    return `${activeCrop} Net Profit Estimate`;
  }
  if (activeCrop && activeLocation) {
    return `${activeCrop} · ${activeLocation.split(',')[0]}`;
  }
  if (activeCrop) return `${activeCrop} Farming Guidance`;

  const trimmed = userMessage.replace(/\s+/g, ' ').trim();
  return trimmed.length > 42 ? `${trimmed.slice(0, 40)}…` : trimmed || 'New Conversation';
}

function buildSuggestedFollowUps(
  lang: LanguageCode,
  intent: AdvisorIntent,
  activeCrop: string | null,
  activeLocation: string | null
): string[] {
  const crop = activeCrop || 'Tomato';
  const loc = activeLocation ? activeLocation.split(',')[0] : 'nearby';

  if (lang === 'kn') {
    if (intent === 'greeting' || intent === 'general_conversation') {
      return ['ಇಂದಿನ ಟೊಮೇಟೊ ಮಂಡಿ ಬೆಲೆ ಏನು?', 'ನಾಳೆ ಮಳೆ ಬರುತ್ತದೆಯೇ?', 'ಟ್ರ್ಯಾಕ್ಟರ್ ಬಾಡಿಗೆಗೆ ಎಲ್ಲಿ ಸಿಗುತ್ತದೆ?'];
    }
    if (intent === 'equipment_storage') {
      return ['ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್ ಲಭ್ಯವಿದೆಯೇ?', 'ಇಂದಿನ ಮಂಡಿ ಬೆಲೆ ತೋರಿಸಿ'];
    }
    return [
      `${crop} ಮಂಡಿ ಬೆಲೆಗಳನ್ನು ಹೋಲಿಸಿ`,
      `${loc} ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ತೋರಿಸಿ`,
      `10 ಕ್ವಿಂಟಾಲ್ ${crop} ನಿವ್ವಳ ಲಾಭ ಲೆಕ್ಕ ಹಾಕಿ`,
    ];
  }

  if (lang === 'hi') {
    if (intent === 'greeting' || intent === 'general_conversation') {
      return ['आज टमाटर का मंडी भाव क्या है?', 'क्या कल बारिश होगी?', 'पास में ट्रैक्टर किराए पर कैसे लें?'];
    }
    if (intent === 'equipment_storage') {
      return ['कोल्ड स्टोरेज की उपलब्धता दिखाएं', 'आज का मंडी भाव देखें'];
    }
    return [
      `${crop} के नजदीकी मंडी भाव की तुलना करें`,
      `${loc} का मौसम पूर्वानुमान बताएं`,
      `10 क्विंटल ${crop} का शुद्ध लाभ निकालें`,
    ];
  }

  if (intent === 'greeting' || intent === 'general_conversation') {
    return [
      "What is today's tomato price?",
      'Will it rain tomorrow?',
      'Should I harvest my tomatoes next week?',
      'How can I rent a tractor?',
    ];
  }
  if (intent === 'context_clarification') {
    if (activeCrop && activeLocation) {
      return [
        `Check ${activeCrop.toLowerCase()} mandi prices`,
        `Check weather in ${loc}`,
        `Should I harvest ${activeCrop.toLowerCase()} next week?`,
      ];
    }
    return ['Kolar, Karnataka', 'Check mandi prices', 'Check weather forecast'];
  }
  if (intent === 'equipment_storage') {
    return ['Show available cold storage', 'Check weather forecast', 'Compare nearby mandis'];
  }
  return [
    `Compare nearby mandis for ${crop}`,
    `Will it rain in ${loc} this week?`,
    `Calculate net profit for 10 quintals of ${crop}`,
  ];
}

export async function processConversationalMessage(params: {
  userId?: number | null;
  conversationId?: number | null;
  message: string;
  preferredLanguage?: LanguageCode;
  locationQuery?: string;
  clientHistory?: ClientHistoryTurn[];
  clientActiveCrop?: string | null;
  clientActiveLocation?: string | null;
}): Promise<ConversationalAdvisorResponse> {
  const start = Date.now();
  const cleanMessage = params.message.trim();
  const lang = detectLanguage(cleanMessage, params.preferredLanguage || 'en');

  // Load user & farm profile if authenticated
  let userRow: any = null;
  let farmerCrops: any[] = [];
  if (params.userId) {
    userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(params.userId);
    farmerCrops = db
      .prepare(
        'SELECT crop_name, variety, crop_stage, expected_harvest_date, cultivated_area, area_unit, location FROM farmer_crops WHERE user_id = ?'
      )
      .all(params.userId);
  }

  // Load or create conversation if authenticated
  let conversationRow: any = null;
  let pastMessages: Array<{ role: string; content: string; intent?: string | null }> = [];

  if (params.userId) {
    if (params.conversationId) {
      conversationRow = db
        .prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?')
        .get(params.conversationId, params.userId);
    }
    if (!conversationRow) {
      const info = db
        .prepare(
          `INSERT INTO conversations (user_id, title, language) VALUES (?, 'New Conversation', ?)`
        )
        .run(params.userId, lang);
      conversationRow = db
        .prepare('SELECT * FROM conversations WHERE id = ?')
        .get(Number(info.lastInsertRowid));
    } else {
      pastMessages = db
        .prepare(
          `SELECT role, content, intent FROM conversation_messages
           WHERE conversation_id = ?
           ORDER BY id ASC`
        )
        .all(conversationRow.id) as Array<{ role: string; content: string; intent?: string | null }>;
    }
  } else if (Array.isArray(params.clientHistory) && params.clientHistory.length > 0) {
    pastMessages = params.clientHistory.slice(-14).map((m) => ({
      role: m.role,
      content: m.content,
      intent: m.intent || null,
    }));
  }

  const memory = buildConversationMemory(
    pastMessages,
    conversationRow?.active_crop || params.clientActiveCrop || null,
    conversationRow?.active_location || params.clientActiveLocation || null
  );

  const classification = classifyConversationalIntent(cleanMessage, memory);
  let intent = classification.intent;

  // Determine updated activeCrop & activeLocation
  let activeCrop = classification.cropsInMsg[0] || memory.activeCrop || null;
  let activeLocation =
    (params.locationQuery ? params.locationQuery.trim() : null) ||
    classification.locationInMsg ||
    memory.activeLocation ||
    null;

  // Resolve effective ambiguous follow-ups
  let includeWeatherAndMandi = false;
  if (intent === 'ambiguous_followup') {
    if (classification.isBothConfirmation) {
      includeWeatherAndMandi = true;
      intent = 'agricultural_question';
    } else if (/rain|tomorrow|weather|ಮಳೆ|बारिश/i.test(cleanMessage)) {
      intent = 'weather_query';
    } else if (/mandi|price|compare|market|sell|ಬೆಲೆ|ಮಂಡಿ|मंडी|भाव/i.test(cleanMessage)) {
      intent = 'mandi_market';
    } else if (/profit|earn|quintal|ಲಾಭ|लाभ/i.test(cleanMessage)) {
      intent = 'profit_calculation';
    } else if (memory.lastIntent === 'weather_query' || memory.lastIntent === 'mandi_market') {
      intent = memory.lastIntent;
    } else {
      intent = 'agricultural_question';
    }
  }

  // Fallback crop from farmer profile ONLY when needed for crop-dependent queries and none in chat memory
  let cropForTools = activeCrop;
  if (!cropForTools && farmerCrops.length > 0 && ['mandi_market', 'profit_calculation', 'agricultural_question'].includes(intent)) {
    cropForTools = farmerCrops[0].crop_name;
  } else if (!cropForTools && userRow?.primary_crops) {
    try {
      const parsed = JSON.parse(userRow.primary_crops);
      if (Array.isArray(parsed) && parsed.length > 0 && ['mandi_market', 'profit_calculation'].includes(intent)) {
        cropForTools = parsed[0];
      }
    } catch {
      // ignore
    }
  }

  // Fallback location ONLY when executing weather/mandi/equipment tools (never for greetings/clarifications)
  const profileLocation =
    [userRow?.village, userRow?.district, userRow?.state].filter(Boolean).join(', ') || null;
  const locationForTools = activeLocation || profileLocation || 'Kolar, Karnataka';

  // Execute ONLY relevant tools for the classified intent
  const cards: AdvisorCard[] = [];
  const sourcesUsed: string[] = [];
  let retrievedFacts: Record<string, any> = {};
  let dataFreshness = 'Conversational Response';

  const needsWeather =
    intent === 'weather_query' ||
    includeWeatherAndMandi ||
    (intent === 'agricultural_question' &&
      /\b(harvest|next week|this week|tomorrow|rain|spoil|store|storage|humidity|ಕೊಯ್ಲು|ಮಳೆ|कटाई|बारिश)\b/i.test(
        cleanMessage
      ));

  const needsMandi =
    intent === 'mandi_market' ||
    intent === 'profit_calculation' ||
    includeWeatherAndMandi;

  const needsEquipment = intent === 'equipment_storage';

  // Geocode once if any location-aware tool runs
  let lat = userRow?.latitude ?? 13.1367;
  let lon = userRow?.longitude ?? 78.1292;
  let resolvedLocationLabel = locationForTools;

  if (needsWeather || needsMandi || needsEquipment) {
    if (activeLocation || (userRow && !userRow.latitude && (userRow.district || userRow.pin_code))) {
      const geo = await geocodeLocation(activeLocation || userRow?.pin_code || `${userRow?.village} ${userRow?.district}`);
      if (geo) {
        lat = geo.latitude;
        lon = geo.longitude;
        resolvedLocationLabel = geo.label;
      }
    }
  }

  if (needsWeather) {
    const matchedFarmerCrop = farmerCrops.find(
      (fc) => fc.crop_name?.toLowerCase() === (cropForTools || 'Tomato').toLowerCase()
    );
    const weather = await getWeatherForLocation({
      latitude: lat,
      longitude: lon,
      label: resolvedLocationLabel,
      cropName: cropForTools || 'Tomato',
      cropStage: matchedFarmerCrop?.crop_stage,
    });
    if (weather.available) {
      sourcesUsed.push(weather.source);
      dataFreshness = weather.isLive ? 'Live Open-Meteo Forecast' : 'Cached Open-Meteo Forecast';
      retrievedFacts.weather = {
        available: true,
        location: weather.location.label,
        isLive: weather.isLive,
        source: weather.source,
        current: weather.current,
        next5Days: weather.forecast.slice(0, 5),
        spoilageRisk: weather.spoilageRisk,
        alerts: weather.alerts,
        insights: weather.insights,
      };
      cards.push({
        type: 'weather',
        title: `Weather Forecast · ${weather.location.label}`,
        location: weather.location.label,
        isLive: Boolean(weather.isLive),
        source: weather.source,
        current: weather.current,
        forecast: weather.forecast.slice(0, 5),
        spoilageRisk: weather.spoilageRisk,
        alerts: weather.alerts,
      });
    } else {
      retrievedFacts.weather = { available: false, reason: weather.error || 'Weather service temporarily unreachable.' };
    }
  }

  if (needsMandi) {
    const commodity = cropForTools;
    if (!commodity) {
      retrievedFacts.mandi = {
        missingCommodity: true,
        note: 'No crop/commodity was specified yet in the conversation.',
      };
    } else {
      const qty = classification.quantityInMsg || memory.activeQuantityQuintals || 10;
      const comparison = compareMarketsForCommodity({
        commodity,
        quantityQuintals: qty,
        userLat: lat,
        userLon: lon,
        preferredState: userRow?.state || undefined,
        preferredLocationLabel: resolvedLocationLabel,
      });
      const trend = getPriceTrends({ commodity });

      if (comparison.comparisons.length > 0) {
        const anyLive = comparison.comparisons.some((c) => c.is_sample === 0);
        const dataSourceLabel = anyLive
          ? 'Agmarknet / data.gov.in (Live)'
          : 'Agmarknet Reference Snapshot (Non-live Demo Dataset)';
        sourcesUsed.push(dataSourceLabel);
        dataFreshness = anyLive
          ? 'Live APMC Feed'
          : 'Reference Snapshot Dataset (Live Exchange Feed Not Active)';

        const topMarkets = comparison.comparisons.slice(0, 4).map((m) => ({
          marketName: m.market_name,
          district: m.district,
          state: m.state,
          modalPrice: m.modal_price,
          minPrice: m.min_price,
          maxPrice: m.max_price,
          unit: m.unit,
          arrivalDate: m.arrival_date,
          distanceKm: m.distanceKm,
          transportEstimate: m.transportEstimate,
          estimatedNetRevenue: m.estimatedNetRevenue,
          isSample: m.is_sample === 1,
        }));

        retrievedFacts.mandi = {
          commodity,
          quantityQuintals: qty,
          requestedLivePrice: classification.wantsLiveCheck,
          hasLiveDataToday: anyLive,
          dataSourceLabel,
          transparencyWarning: anyLive
            ? 'Live Agmarknet records available.'
            : 'IMPORTANT: Live today APMC/data.gov.in feed is NOT active right now. These records are clearly labeled Reference Snapshot data (is_sample = 1) from the local database—never present them as live today exchange prices.',
          topMarkets,
          bestNetMarket: topMarkets[0],
          trend: trend.sufficientData ? trend.explanation : trend.explanation,
        };

        if (intent === 'profit_calculation') {
          const userPrice = classification.priceInMsg || memory.activePricePerQuintal;
          const chosenMarket = topMarkets[0];
          const effectivePrice = userPrice || chosenMarket.modalPrice;
          const grossRevenue = Math.round(qty * effectivePrice);
          const transportEst = chosenMarket.transportEstimate;
          const netRevenue = grossRevenue - transportEst;

          retrievedFacts.profitCalculation = {
            commodity,
            quantityQuintals: qty,
            sellingPricePerQuintal: effectivePrice,
            priceOrigin: userPrice
              ? 'User-provided selling price'
              : `${chosenMarket.marketName} (${anyLive ? 'Live' : 'Reference Snapshot'} modal rate)`,
            marketName: userPrice ? 'Custom Estimate' : chosenMarket.marketName,
            priceSourceNote: userPrice
              ? 'Calculated using your stated price'
              : `Using ${chosenMarket.marketName} ${anyLive ? 'live' : 'reference snapshot'} modal price`,
            grossRevenue,
            transportEstimate: transportEst,
            netRevenue,
          };

          cards.push({
            type: 'profit',
            title: `Net Return Estimate · ${qty} qtl ${commodity}`,
            commodity,
            quantityQuintals: qty,
            sellingPricePerQuintal: effectivePrice,
            priceSourceNote: userPrice
              ? 'Calculated using your stated price'
              : `Using ${chosenMarket.marketName} ${anyLive ? 'live' : 'reference snapshot'} modal price`,
            marketName: userPrice ? 'Custom Price' : chosenMarket.marketName,
            grossRevenue,
            transportEstimate: transportEst,
            netRevenue,
            alternatives: topMarkets.slice(0, 3).map((m) => ({
              marketName: m.marketName,
              modalPrice: m.modalPrice,
              netRevenue: Math.round(qty * m.modalPrice) - m.transportEstimate,
              distanceKm: m.distanceKm,
            })),
          });
        } else {
          // If user specifically asked for LIVE price and no live data exists, still include card clearly labeled or omit if no live match
          cards.push({
            type: 'mandi',
            title: `${commodity} Mandi Prices${anyLive ? ' (Live)' : ' (Reference Snapshot)'}`,
            commodity,
            isLive: anyLive,
            source: dataSourceLabel,
            transparencyNote: anyLive
              ? 'Live Agmarknet / data.gov.in APMC rates.'
              : 'Reference snapshot rates only — live daily APMC feed is not currently verified.',
            markets: topMarkets,
            trend: trend.explanation,
          });
        }
      } else {
        retrievedFacts.mandi = {
          commodity,
          available: false,
          hasLiveDataToday: false,
          note: `No mandi price records found in the database for ${commodity}.`,
        };
      }
    }
  }

  if (needsEquipment) {
    const wantsStorage = /\b(storage|cold storage|godown|warehouse)\b|ಶೀತಲ|ಸಂಗ್ರಹಣೆ|गोदाम|स्टोरेज/i.test(cleanMessage);
    const wantsTractor = /\b(tractor|ಟ್ರ್ಯಾಕ್ಟರ್|ट्रैक्टर)\b/i.test(cleanMessage);
    const wantsHarvester = /\b(harvester|combine|ಕೊಯ್ಲು ಯಂತ್ರ|हार्वेस्टर)\b/i.test(cleanMessage);

    let equipRows = db
      .prepare(
        `SELECT id, title, category, rental_price, pricing_unit, village, district, availability
         FROM equipment_listings WHERE is_moderated = 0 AND availability = 'available'
         ORDER BY created_at DESC LIMIT 6`
      )
      .all() as any[];

    if (wantsTractor) {
      const tractorRows = equipRows.filter(
        (e) => /tractor/i.test(e.category) || /tractor/i.test(e.title)
      );
      if (tractorRows.length > 0) equipRows = tractorRows;
    } else if (wantsHarvester) {
      const harvRows = equipRows.filter(
        (e) => /harvester/i.test(e.category) || /harvester/i.test(e.title)
      );
      if (harvRows.length > 0) equipRows = harvRows;
    }

    const storageRows = db
      .prepare(
        `SELECT id, title, category, rental_price, pricing_unit, capacity_quintals, village, district
         FROM storage_listings WHERE is_moderated = 0 AND availability = 'available'
         ORDER BY created_at DESC LIMIT 4`
      )
      .all() as any[];

    sourcesUsed.push('Krishi Mitra Cooperative Marketplace');
    dataFreshness = 'Live Marketplace Directory';

    retrievedFacts.marketplace = {
      locationContext: resolvedLocationLabel,
      equipment: equipRows,
      storage: wantsStorage ? storageRows : storageRows.slice(0, 2),
      howToBook:
        'Open the Equipment & Storage tab in Krishi Mitra, choose dates, review total rental estimate, and submit a booking request directly to the owner.',
    };

    cards.push({
      type: 'marketplace',
      title: wantsStorage ? 'Available Storage Facilities' : 'Available Farm Equipment',
      equipment: equipRows.slice(0, 4).map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category,
        rentalPrice: e.rental_price,
        pricingUnit: e.pricing_unit,
        village: e.village,
        district: e.district,
        availability: e.availability,
      })),
      storage: (wantsStorage ? storageRows : []).map((s) => ({
        id: s.id,
        title: s.title,
        category: s.category,
        rentalPrice: s.rental_price,
        pricingUnit: s.pricing_unit,
        capacityQuintals: s.capacity_quintals,
        village: s.village,
        district: s.district,
      })),
    });
  }

  if (intent === 'agricultural_question' && cropForTools) {
    const cropCatalog = db
      .prepare('SELECT * FROM crops WHERE LOWER(name) = LOWER(?)')
      .get(cropForTools) as any;
    const matchingFarmerCrop = farmerCrops.find(
      (fc) => fc.crop_name.toLowerCase() === cropForTools!.toLowerCase()
    );
    if (cropCatalog || matchingFarmerCrop) {
      sourcesUsed.push('Krishi Mitra Crop Intelligence Catalog');
      retrievedFacts.cropGuidance = {
        crop: cropForTools,
        catalog: cropCatalog || null,
        farmerRecord: matchingFarmerCrop || null,
      };
    }
    if (retrievedFacts.weather?.available && /\b(harvest|pick|ಕೊಯ್ಲು|कटाई)\b/i.test(cleanMessage)) {
      cards.push({
        type: 'harvest_advice',
        title: `Harvest Readiness · ${cropForTools}`,
        crop: cropForTools,
        riskLevel: retrievedFacts.weather.spoilageRisk?.level || 'Info',
        summary:
          retrievedFacts.weather.insights?.[0] ||
          `Monitor ${cropForTools} maturity and morning harvest windows around ${resolvedLocationLabel}.`,
        nextAction:
          'Check fruit/grain maturity stage and plan harvesting during cool, dry morning hours.',
        warnings: (retrievedFacts.weather.alerts || []).map((a: any) => a.recommendedAction),
      });
    }
  }

  // Generate conversational response (Gemini first, deterministic multilingual fallback second)
  let assistantText = '';
  let modelUsed = 'rule-based-fallback';

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const targetLangLabel =
        lang === 'kn' ? 'Kannada (ಕನ್ನಡ)' : lang === 'hi' ? 'Hindi (हिन्दी)' : 'English';

      const recentHistoryText = pastMessages
        .slice(-8)
        .map((m) => `${m.role === 'user' ? 'Farmer' : 'Krishi Mitra'}: ${m.content}`)
        .join('\n');

      const systemInstruction = `You are Krishi Mitra AI, a warm, intelligent, natural conversational agricultural assistant for Indian farmers (like ChatGPT, specialized in Indian farming).

CRITICAL RULES:
1. Respond ENTIRELY in ${targetLangLabel}. Match natural, respectful, clear farmer-friendly phrasing.
2. NEVER dump unrequested weather forecasts, mandi prices, or recommendations for greetings ("Hi", "Namaskara") or general capability questions ("What can you do?").
3. For greetings or general small talk: respond warmly and concisely, mention briefly how you can help (crop care, weather, mandi prices, profit estimates, equipment rentals), and invite their question.
4. Use conversation context naturally. Do NOT re-greet on follow-up turns unless the farmer greeted you in this message. Remember the active crop (${activeCrop || 'none yet'}) and active location (${activeLocation || 'none yet'}) from prior turns without re-asking for them.
5. If a topic switch occurs (e.g., farmer previously talked about tomatoes and now asks how to rent a tractor), switch completely to the new topic.
6. If critical information is missing (for example, farmer only said "I grow tomatoes." without a location or question, or asks whether to harvest without sharing maturity stage), ask ONE short, helpful clarifying question.
7. Strictly ground all numbers, weather, prices, and equipment listings ONLY in the PROVIDED TOOL DATA JSON. NEVER invent prices, rainfall percentages, or live rates.
8. TRANSPARENCY ON LIVE PRICES: If the farmer asks for "live" prices and retrievedFacts.mandi.hasLiveDataToday is false, you MUST honestly state that live real-time mandi prices cannot be verified right now (live APMC/data.gov.in exchange feed is not active), and if reference snapshot prices are present, label them clearly as historical/reference snapshot data—never claim they are live today prices!
9. Never prescribe specific chemical pesticide dosages or unverified chemical sprays; suggest consulting a local KVK or agricultural officer for chemical treatments.
10. Keep formatting clean and readable: short paragraphs, simple bullet points where helpful, no JSON output, no system notes or internal variable names.`;

      const promptPayload = {
        intent,
        activeCropFromMemory: activeCrop,
        activeLocationFromMemory: activeLocation,
        conversationSummary: conversationRow?.summary || '',
        recentTurns: recentHistoryText || '(New conversation)',
        farmerProfileIfSignedIn: userRow
          ? {
              name: userRow.full_name,
              location: profileLocation,
              registeredCrops: farmerCrops,
            }
          : null,
        currentUserMessage: cleanMessage,
        retrievedFacts: Object.keys(retrievedFacts).length > 0 ? retrievedFacts : 'NONE (Do not fabricate or bring up weather/mandi numbers)',
      };

      const geminiPromise = ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify(promptPayload),
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini timeout after 15s')), 15000)
      );

      const response = await Promise.race([geminiPromise, timeoutPromise]);
      const text = (response.text || '').trim();
      if (text) {
        assistantText = text;
        modelUsed = 'gemini-4-hydrogen';
        db.prepare('INSERT INTO api_logs (service, endpoint, status_code, latency_ms) VALUES (?, ?, ?, ?)')
          .run('google-gemini', 'gemini-4-hydrogen-chat', 200, Date.now() - start);
      }
    } catch (err: any) {
      db.prepare(
        'INSERT INTO api_logs (service, endpoint, status_code, latency_ms, error_message) VALUES (?, ?, ?, ?, ?)'
      ).run('google-gemini', 'gemini-4-hydrogen-chat', 502, Date.now() - start, err?.message || 'Gemini failed');
    }
  }

  if (!assistantText) {
    assistantText = buildDeterministicReply({
      lang,
      intent,
      cleanMessage,
      activeCrop,
      activeLocation,
      wantsLiveCheck: classification.wantsLiveCheck,
      locationInMsg: classification.locationInMsg,
      retrievedFacts,
      memory,
      userRow,
    });
  }

  // Auto-update conversation title and save messages if authenticated
  const nextTitle = createAutoTitle(
    conversationRow?.title || 'New Conversation',
    cleanMessage,
    intent,
    activeCrop,
    activeLocation
  );

  const nowIso = new Date().toISOString();
  let userMessageObj: ChatMessage = {
    id: `u-${Date.now()}`,
    conversationId: conversationRow?.id ?? null,
    role: 'user',
    content: cleanMessage,
    language: lang,
    intent,
    createdAt: nowIso,
  };

  let assistantMessageObj: ChatMessage = {
    id: `a-${Date.now() + 1}`,
    conversationId: conversationRow?.id ?? null,
    role: 'assistant',
    content: assistantText,
    language: lang,
    intent,
    cards,
    sources: sourcesUsed,
    dataFreshness,
    modelUsed,
    createdAt: nowIso,
  };

  if (conversationRow) {
    const uInfo = db
      .prepare(
        `INSERT INTO conversation_messages (conversation_id, role, content, language, intent)
         VALUES (?, 'user', ?, ?, ?)`
      )
      .run(conversationRow.id, cleanMessage, lang, intent);

    const aInfo = db
      .prepare(
        `INSERT INTO conversation_messages (conversation_id, role, content, language, intent, cards_json, sources_json, model_used)
         VALUES (?, 'assistant', ?, ?, ?, ?, ?, ?)`
      )
      .run(
        conversationRow.id,
        assistantText,
        lang,
        intent,
        JSON.stringify(cards),
        JSON.stringify(sourcesUsed),
        modelUsed
      );

    // Lightweight rolling summary if conversation grows beyond 10 turns
    let summaryText = conversationRow.summary || '';
    const msgCount = (
      db
        .prepare('SELECT COUNT(*) as c FROM conversation_messages WHERE conversation_id = ?')
        .get(conversationRow.id) as { c: number }
    ).c;

    if (msgCount > 10) {
      const older = db
        .prepare(
          `SELECT role, content FROM conversation_messages
           WHERE conversation_id = ? ORDER BY id ASC LIMIT ?`
        )
        .all(conversationRow.id, Math.max(0, msgCount - 8)) as Array<{ role: string; content: string }>;
      summaryText = `Earlier context: Crop=${activeCrop || 'unspecified'}, Location=${activeLocation || 'unspecified'}. Recent early topics: ${older
        .filter((o) => o.role === 'user')
        .slice(-3)
        .map((o) => o.content.slice(0, 60))
        .join('; ')}`;
    }

    db.prepare(
      `UPDATE conversations
       SET title = ?, summary = ?, active_crop = ?, active_location = ?, language = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextTitle, summaryText, activeCrop, activeLocation, lang, conversationRow.id);

    userMessageObj.id = Number(uInfo.lastInsertRowid);
    assistantMessageObj.id = Number(aInfo.lastInsertRowid);
  }

  return {
    conversationId: conversationRow?.id ?? null,
    conversationTitle: nextTitle,
    userMessage: userMessageObj,
    assistantMessage: assistantMessageObj,
    activeCrop,
    activeLocation,
    suggestedFollowUps: buildSuggestedFollowUps(lang, intent, activeCrop, activeLocation),
  };
}

function buildDeterministicReply(ctx: {
  lang: LanguageCode;
  intent: AdvisorIntent;
  cleanMessage: string;
  activeCrop: string | null;
  activeLocation: string | null;
  wantsLiveCheck: boolean;
  locationInMsg: string | null;
  retrievedFacts: Record<string, any>;
  memory: ConversationMemory;
  userRow: any;
}): string {
  const { lang, intent, cleanMessage, activeCrop, activeLocation, retrievedFacts } = ctx;
  const lower = cleanMessage.toLowerCase();

  // 1. GREETING / SMALL TALK
  if (intent === 'greeting') {
    if (/thank|ಧನ್ಯವಾದ|धन्यवाद|शुक्रिया/i.test(cleanMessage)) {
      if (lang === 'kn') return 'ನಿಮಗೆ ಸಹಾಯ ಮಾಡಲು ಸಂತೋಷವಾಗಿದೆ! ಇನ್ನೂ ಯಾವುದಾದರೂ ಕೃಷಿ, ಹವಾಮಾನ ಅಥವಾ ಮಂಡಿ ಬೆಲೆ ಬಗ್ಗೆ ಕೇಳಬೇಕಾದರೆ ದಯವಿಟ್ಟು ಕೇಳಿ.';
      if (lang === 'hi') return 'आपकी मदद करके खुशी हुई! खेती, मौसम या मंडी भाव से जुड़ा कोई और सवाल हो तो बेझिझक पूछें।';
      return "You're very welcome! Feel free to ask anytime if you need help with your crops, weather, or mandi prices.";
    }
    if (/bye|goodbye|see you|ಹೋಗಿ ಬರುತ್ತೇನೆ|अलविदा/i.test(cleanMessage)) {
      if (lang === 'kn') return 'ಸರಿ, ಮತ್ತೆ ಭೇಟಿಯಾಗೋಣ! ನಿಮ್ಮ ಕೃಷಿ ಚಟುವಟಿಕೆಗಳಿಗೆ ಶುಭವಾಗಲಿ.';
      if (lang === 'hi') return 'अलविदा! आपकी खेती के लिए शुभकामनाएँ। जरूरत पड़ने पर फिर पूछें।';
      return 'Goodbye, and wishing you a great harvest! Come back anytime you need farming support.';
    }
    if (lang === 'kn') {
      return `ನಮಸ್ಕಾರ! 👋 ಕೃಷಿ ಮಿತ್ರಕ್ಕೆ ಸ್ವಾಗತ.\n\nನಾನು ನಿಮ್ಮ ಕೃಷಿ ಸಹಾಯಕ. ಬೆಳೆ ನಿರ್ವಹಣೆ, ಮಂಡಿ ಬೆಲೆಗಳು, ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ, ಕೊಯ್ಲು ಯೋಜನೆ ಮತ್ತು ಕೃಷಿ ಉಪಕರಣ ಬಾಡಿಗೆಯಲ್ಲಿ ನಿಮಗೆ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ.\n\nಇಂದು ನಿಮಗೆ ಯಾವ ವಿಷಯದಲ್ಲಿ ಸಹಾಯ ಬೇಕು?`;
    }
    if (lang === 'hi') {
      return `नमस्ते! 👋 कृषि मित्र में आपका स्वागत है।\n\nमैं आपका कृषि सहायक हूँ। मैं फसल प्रबंधन, मंडी भाव, मौसम पूर्वानुमान, कटाई योजना और ट्रैक्टर/भंडारण किराए में आपकी मदद कर सकता हूँ।\n\nआज आप किस विषय में जानकारी चाहते हैं?`;
    }
    return `Hello! 👋 Welcome to Krishi Mitra.\n\nI'm your agricultural assistant. I can help you with crop management, mandi prices, weather forecasts, harvesting decisions, profit estimates, and renting nearby farm equipment.\n\nWhat would you like to know today?`;
  }

  // 2. GENERAL CONVERSATION
  if (intent === 'general_conversation') {
    if (/mandi prices work|agmarknet|apmc|ಮಂಡಿ ಬೆಲೆ ಹೇಗೆ|मंडी भाव कैसे/i.test(lower)) {
      if (lang === 'kn') {
        return 'ಮಂಡಿ ಬೆಲೆಗಳು ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆಗಳಲ್ಲಿ ನಡೆಯುವ ಹರಾಜಿನ ಆಧಾರದ ಮೇಲೆ ನಿರ್ಧಾರವಾಗುತ್ತವೆ. ಕನಿಷ್ಠ, ಗರಿಷ್ಠ ಮತ್ತು ಮಾದರಿ (Modal) ಬೆಲೆಗಳನ್ನು ಆ ದಿನದ ಆವಕ ಹಾಗೂ ಗುಣಮಟ್ಟದ ಆಧಾರದ ಮೇಲೆ ದಾಖಲಿಸಲಾಗುತ್ತದೆ. ಸಾಗಾಣಿಕೆ ವೆಚ್ಚವನ್ನು ಕಳೆದು ನಿವ್ವಳ ಲಾಭ ಬರುವ ಮಂಡಿಯನ್ನು ಆಯ್ಕೆ ಮಾಡುವುದು ಉತ್ತಮ.';
      }
      if (lang === 'hi') {
        return 'मंडी भाव हर दिन एपीएमसी (APMC) बाजारों में फसल की आवक, गुणवत्ता और मांग के आधार पर नीलामी से तय होते हैं। इसमें न्यूनतम, अधिकतम और मॉडल भाव (सबसे सामान्य बिक्री भाव) शामिल होते हैं। हमेशा अपने परिवहन खर्च को घटाकर शुद्ध मुनाफा देखें।';
      }
      return 'Mandi prices are determined daily at APMC agricultural markets based on arrivals, produce quality, and buyer demand. Markets report three figures per quintal: **minimum**, **maximum**, and **modal price** (the rate at which most produce traded). When deciding where to sell, always subtract your transport and loading expenses from the modal price to compare true net returns.';
    }
    if (lang === 'kn') {
      return `ನಾನು ಕನ್ನಡ, ಹಿಂದಿ ಮತ್ತು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ನಿಮಗೆ ಈ ಕೆಳಗಿನಂತೆ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ:\n- **ಬೆಳೆ ಸಲಹೆ ಮತ್ತು ಕೊಯ್ಲು ಯೋಜನೆ** (ಬೆಳೆ ಸ್ಥಿತಿ ಮತ್ತು ಹವಾಮಾನದ ಆಧಾರದ ಮೇಲೆ)\n- **ಸ್ಥಳೀಯ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ** ಮತ್ತು ಮಳೆ ಎಚ್ಚರಿಕೆಗಳು\n- **ಮಂಡಿ ಬೆಲೆ ಹೋಲಿಕೆ** ಹಾಗೂ ನಿವ್ವಳ ಲಾಭ ಲೆಕ್ಕಾಚಾರ\n- **ಟ್ರ್ಯಾಕ್ಟರ್, ಯಂತ್ರೋಪಕರಣ ಮತ್ತು ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್ ಬಾಡಿಗೆ** ಮಾಹಿತಿ\n\nನಿಮ್ಮ ಬೆಳೆ ಅಥವಾ ಸ್ಥಳದ ಬಗ್ಗೆ ಹೇಳಿ, ಪ್ರಾರಂಭಿಸೋಣ!`;
    }
    if (lang === 'hi') {
      return `मैं हिंदी, कन्नड़ और अंग्रेज़ी में आपकी इन कामों में मदद कर सकता हूँ:\n- **फसल देखभाल और कटाई का सही समय** जानना\n- **स्थानीय मौसम पूर्वानुमान** और बारिश से बचाव की सलाह\n- **मंडी भाव की तुलना** और शुद्ध लाभ (Net Profit) की गणना\n- **ट्रैक्टर, मशीनरी और कोल्ड स्टोरेज** किराए पर ढूंढना\n\nअपनी फसल या शहर/गाँव का नाम बताएं और पूछना शुरू करें!`;
    }
    return `I can assist you in English, Kannada, and Hindi across every stage of farming and selling:\n\n- **Crop & Harvest Guidance:** Timing harvests, reducing post-harvest spoilage, and crop-specific care\n- **Weather Intelligence:** Local forecasts, rainfall probabilities, and field-work safety\n- **Mandi Prices & Profit Calculation:** Comparing nearby APMC markets and estimating net returns after transport\n- **Equipment & Cold Storage:** Finding tractors, harvesters, sprayers, and storage facilities\n\nTell me which crop you're growing or ask any farming question!`;
  }

  // 3. CONTEXT CLARIFICATION (e.g. "I grow tomatoes." or "Kolar.")
  if (intent === 'context_clarification') {
    if (ctx.locationInMsg && activeCrop) {
      if (lang === 'kn') {
        return `ಚೆನ್ನಾಗಿದೆ! **${activeLocation}** ಪ್ರದೇಶದಲ್ಲಿ ನಿಮ್ಮ **${activeCrop}** ಬೆಳೆಯ ಮಾಹಿತಿಯನ್ನು ನಾನು ಗುರುತಿಸಿದ್ದೇನೆ.\n\nಈಗ ನಿಮಗೆ ಇಂದಿನ ಮಂಡಿ ಬೆಲೆ, ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಅಥವಾ ಕೊಯ್ಲು ಸಲಹೆ ಬೇಕೇ?`;
      }
      if (lang === 'hi') {
        return `बहुत बढ़िया! मैंने **${activeLocation}** में आपकी **${activeCrop}** फसल नोट कर ली है।\n\nक्या आप आज के मंडी भाव, मौसम का पूर्वानुमान या कटाई की सलाह देखना चाहेंगे?`;
      }
      if (/\bnext week\b/i.test(cleanMessage)) {
        return `That's great! Since you're growing **${activeCrop}** in **${activeLocation}** and it will be ready next week, I can help you plan your harvest.\n\nWe can check the upcoming weather forecast and available ${activeCrop.toLowerCase()} mandi prices to help you decide when and where to sell.\n\n**Would you like me to check both?**`;
      }
      return `Got it — I've noted **${activeLocation}** for your **${activeCrop}** crop.\n\nHow can I help with it today? We can check today's mandi prices, the upcoming weather forecast, or harvest planning.`;
    }
    if (activeCrop && !activeLocation) {
      if (lang === 'kn') {
        return `ಚೆನ್ನಾಗಿದೆ, ನೀವು **${activeCrop}** ಬೆಳೆಯುತ್ತಿದ್ದೀರಿ! ನಿಮಗೆ ನಿಖರವಾದ ಹವಾಮಾನ ಮತ್ತು ಹತ್ತಿರದ ಮಂಡಿ ಬೆಲೆ ಮಾಹಿತಿ ನೀಡಲು, **ನಿಮ್ಮ ಗ್ರಾಮ ಅಥವಾ ಜಿಲ್ಲೆ ಯಾವುದು** ಎಂದು ತಿಳಿಸಿ. ಜೊತೆಗೆ ಕೊಯ್ಲು, ಬೆಲೆ ಅಥವಾ ಬೆಳೆ ನಿರ್ವಹಣೆಯಲ್ಲಿ ಯಾವ ಸಹಾಯ ಬೇಕು?`;
      }
      if (lang === 'hi') {
        return `बहुत बढ़िया, आप **${activeCrop}** उगाते हैं! सटीक मौसम और नजदीकी मंडी भाव की जानकारी देने के लिए, कृपया बताएं कि **आपका गाँव या जिला कौन-सा है**? आप कटाई, कीमत या फसल देखभाल में से किस बारे में जानना चाहते हैं?`;
      }
      return `Got it — you grow **${activeCrop}**! To give you accurate local guidance, **which village or district is your farm located in**, and would you like help with harvest planning, weather, or mandi prices?`;
    }
    return `Thanks for sharing **${activeLocation || 'that'}**! Which crop are you growing, and what would you like to check today?`;
  }

  // 4. WEATHER QUERY
  if (intent === 'weather_query') {
    const w = retrievedFacts.weather;
    if (!w || !w.current) {
      if (lang === 'kn') return `${activeLocation || 'ನಿಮ್ಮ ಪ್ರದೇಶ'}ದ ಹವಾಮಾನ ಮಾಹಿತಿಯನ್ನು ತಾತ್ಕಾಲಿಕವಾಗಿ ಪಡೆಯಲು ಸಾಧ್ಯವಾಗುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.`;
      if (lang === 'hi') return `${activeLocation || 'आपके क्षेत्र'} का मौसम डेटा अभी उपलब्ध नहीं हो पा रहा है। कृपया कुछ देर बाद पुनः प्रयास करें।`;
      return `I couldn't reach the live weather service for ${activeLocation || 'your location'} right now. Please try again shortly or check the Weather tab.`;
    }
    const today = w.next5Days?.[0];
    const tomorrow = w.next5Days?.[1];
    if (lang === 'kn') {
      return `**${w.location}** ಹವಾಮಾನ ವರದಿ (${w.isLive ? 'ಲೈವ್' : 'ಕ್ಯಾಶ್ ಮಾಡಿದ'} Open-Meteo ಡೇಟಾ):\n- ಪ್ರಸ್ತುತ: **${w.current.temperature}°C**, ತೇವಾಂಶ **${w.current.humidity}%**, ಸ್ಥಿತಿ: ${w.current.condition}\n${tomorrow ? `- ನಾಳೆ (${tomorrow.date}): ಕನಿಷ್ಠ ${tomorrow.tempMin}°C / ಗರಿಷ್ಠ ${tomorrow.tempMax}°C, ಮಳೆ ಸಾಧ್ಯತೆ **${tomorrow.rainProbability}%** (${tomorrow.precipitationSum} mm)` : ''}\n\n${tomorrow && tomorrow.rainProbability >= 50 ? 'ನಾಳೆ ಮಳೆ ಸಾಧ್ಯತೆ ಹೆಚ್ಚಿರುವುದರಿಂದ ಕೊಯ್ಲು ಮಾಡಿದ ಬೆಳೆಯನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಮುಚ್ಚಿಡಿ.' : 'ಹವಾಮಾನವು ಕೃಷಿ ಚಟುವಟಿಕೆಗಳಿಗೆ ಅನುಕೂಲಕರವಾಗಿದೆ.'}`;
    }
    if (lang === 'hi') {
      return `**${w.location}** का मौसम (${w.isLive ? 'लाइव' : 'कैश्ड'} Open-Meteo डेटा):\n- वर्तमान: **${w.current.temperature}°C**, नमी **${w.current.humidity}%**, स्थिति: ${w.current.condition}\n${tomorrow ? `- कल (${tomorrow.date}): न्यूनतम ${tomorrow.tempMin}°C / अधिकतम ${tomorrow.tempMax}°C, बारिश की संभावना **${tomorrow.rainProbability}%** (${tomorrow.precipitationSum} mm)` : ''}\n\n${tomorrow && tomorrow.rainProbability >= 50 ? 'कल बारिश की संभावना अधिक है, इसलिए कटी हुई फसल को ढककर सुरक्षित रखें।' : 'मौसम खेती के कामों के लिए अनुकूल दिख रहा है।'}`;
    }
    const rainNote =
      tomorrow && tomorrow.rainProbability >= 50
        ? `Rain probability tomorrow is **${tomorrow.rainProbability}%** (${tomorrow.precipitationSum} mm), so protect harvested produce and avoid open-field drying.`
        : `Rain probability tomorrow is low (**${tomorrow?.rainProbability ?? w.current.rainProbability}%**), making conditions favorable for field operations${activeCrop ? ` and ${activeCrop.toLowerCase()} handling` : ''}.`;
    return `Here is the latest weather outlook for **${w.location}** (${w.isLive ? 'Live' : 'Cached'} Open-Meteo):\n\n- **Right now:** ${w.current.temperature}°C, ${w.current.condition}, ${w.current.humidity}% humidity\n${today ? `- **Today (${today.date}):** ${today.tempMin}°C – ${today.tempMax}°C, ${today.rainProbability}% rain chance\n` : ''}${tomorrow ? `- **Tomorrow (${tomorrow.date}):** ${tomorrow.tempMin}°C – ${tomorrow.tempMax}°C, ${tomorrow.rainProbability}% rain chance (${tomorrow.precipitationSum} mm)\n` : ''}\n${rainNote}`;
  }

  // 5. MANDI & MARKET QUESTIONS
  if (intent === 'mandi_market') {
    const m = retrievedFacts.mandi;
    if (m?.missingCommodity) {
      if (lang === 'kn') return 'ಯಾವ ಬೆಳೆಯ ಮಂಡಿ ಬೆಲೆಯನ್ನು ತಿಳಿಯಲು ಬಯಸುತ್ತೀರಿ? (ಉದಾಹರಣೆಗೆ: ಟೊಮೇಟೊ, ಈರುಳ್ಳಿ, ಆಲೂಗಡ್ಡೆ, ರಾಗಿ)';
      if (lang === 'hi') return 'आप किस फसल का मंडी भाव देखना चाहते हैं? (जैसे: टमाटर, प्याज, आलू, मक्का)';
      return 'Which crop would you like me to check mandi prices for? (For example: Tomato, Onion, Potato, or Ragi.)';
    }
    if (!m || m.available === false) {
      return `I checked our mandi database for **${activeCrop}**, but there are currently no verified market records available. You can check the official Agmarknet portal or contact your nearest APMC yard for today's auction rate.`;
    }
    // Scenario 10: Live check requested when only sample/snapshot exists
    if (ctx.wantsLiveCheck && !m.hasLiveDataToday) {
      const sampleLines = (m.topMarkets || [])
        .slice(0, 3)
        .map((mk: any) => `- **${mk.marketName}** (${mk.district}): ₹${mk.modalPrice}/qtl *(recorded ${mk.arrivalDate} — reference snapshot)*`)
        .join('\n');
      if (lang === 'kn') {
        return `ಕ್ಷಮಿಸಿ, **${m.commodity}** ಬೆಳೆಗೆ ಇಂದಿನ **ಲೈವ್ (ನೇರ)** ಮಂಡಿ ಬೆಲೆಗಳನ್ನು ಈಗ ದೃಢೀಕರಿಸಲು ಸಾಧ್ಯವಾಗುತ್ತಿಲ್ಲ ಏಕೆಂದರೆ ಲೈವ್ Agmarknet / data.gov.in ಫೀಡ್ ಪ್ರಸ್ತುತ ಸಕ್ರಿಯವಾಗಿಲ್ಲ.\n\nನಮ್ಮ ಡೇಟಾಬೇಸ್‌ನಲ್ಲಿರುವ ಉಲ್ಲೇಖ (Reference Snapshot) ದರಗಳು ಮಾತ್ರ ಇಲ್ಲಿವೆ (ಇವು ಇಂದಿನ ಲೈವ್ ಬೆಲೆಗಳಲ್ಲ):\n${sampleLines}\n\nಇಂದಿನ ನಿಖರ ಬೆಲೆಗಾಗಿ ದಯವಿಟ್ಟು ನಿಮ್ಮ ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ಕಚೇರಿ ಅಥವಾ Agmarknet ಪೋರ್ಟಲ್ ಪರಿಶೀಲಿಸಿ.`;
      }
      if (lang === 'hi') {
        return `क्षमा करें, मैं अभी **${m.commodity}** का **लाइव (आज का वास्तविक)** मंडी भाव सत्यापित नहीं कर सकता क्योंकि लाइव Agmarknet / data.gov.in फ़ीड वर्तमान में सक्रिय नहीं है।\n\nहमारे पास केवल संदर्भ (Reference Snapshot) रिकॉर्ड उपलब्ध हैं (ये आज के लाइव भाव नहीं हैं):\n${sampleLines}\n\nआज के सटीक भाव के लिए कृपया अपनी नजदीकी APMC मंडी या Agmarknet पोर्टल से पुष्टि करें।`;
      }
      return `I cannot verify **live today's** mandi prices for **${m.commodity}** right now, because the live Agmarknet / data.gov.in API feed is not currently active in this workspace.\n\nFor reference only, here are the stored **non-live reference snapshot** records in our database (please do not treat these as today's live auction rates):\n${sampleLines}\n\nTo verify today's live rate, please check your nearest APMC market yard or configure a live \`DATA_GOV_API_KEY\` in Mandi Prices.`;
    }

    const best = m.bestNetMarket;
    const lines = (m.topMarkets || [])
      .slice(0, 3)
      .map(
        (mk: any) =>
          `- **${mk.marketName}** (${mk.district}): ₹${mk.modalPrice}/qtl (range ₹${mk.minPrice}–₹${mk.maxPrice})${mk.distanceKm != null ? ` · ~${mk.distanceKm} km away` : ''}`
      )
      .join('\n');
    const disclaimer = m.hasLiveDataToday
      ? 'Source: Live Agmarknet / data.gov.in feed.'
      : '*Note: These figures are from our stored Agmarknet reference snapshot dataset (not a live daily ticker).*';

    if (lang === 'kn') {
      return `**${m.commodity}** ಮಂಡಿ ಬೆಲೆ ಹೋಲಿಕೆ (${activeLocation || 'ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆಗಳು'}):\n\n${lines}\n\nಸಾಗಾಣಿಕೆ ವೆಚ್ಚ ಅಂದಾಜು ಸೇರಿಸಿ ನೋಡಿದಾಗ **${best.marketName}** ಮಾರುಕಟ್ಟೆಯು ಉತ್ತಮ ನಿವ್ವಳ ಆದಾಯ ನೀಡುತ್ತಿದೆ.\n${disclaimer}`;
    }
    if (lang === 'hi') {
      return `**${m.commodity}** मंडी भाव तुलना (${activeLocation || 'नजदीकी मंडियां'}):\n\n${lines}\n\nपरिवहन खर्च को ध्यान में रखने पर **${best.marketName}** बेहतर शुद्ध आय दे रही है।\n${disclaimer}`;
    }
    return `Here is the mandi comparison for **${m.commodity}**${activeLocation ? ` near **${activeLocation}**` : ''}:\n\n${lines}\n\nFactoring in estimated transport, **${best.marketName}** currently gives the strongest estimated net return.\n\n${disclaimer}`;
  }

  // 6. PROFIT CALCULATION
  if (intent === 'profit_calculation') {
    const p = retrievedFacts.profitCalculation;
    if (!p) {
      if (lang === 'kn') return 'ನಿವ್ವಳ ಲಾಭವನ್ನು ಲೆಕ್ಕಹಾಕಲು ದಯವಿಟ್ಟು ನಿಮ್ಮ ಬೆಳೆಯ ಹೆಸರು ಮತ್ತು ಪ್ರಮಾಣವನ್ನು (ಕ್ವಿಂಟಾಲ್‌ಗಳಲ್ಲಿ) ತಿಳಿಸಿ.';
      if (lang === 'hi') return 'शुद्ध लाभ निकालने के लिए कृपया अपनी फसल का नाम और मात्रा (क्विंटल में) बताएं।';
      return 'To calculate your net profit, please share which crop you are selling and the quantity in quintals (plus your expected selling price if you already have an offer).';
    }
    if (lang === 'kn') {
      return `**${p.quantityQuintals} ಕ್ವಿಂಟಾಲ್ ${p.commodity}** ಅಂದಾಜು ಲಾಭದ ಲೆಕ್ಕಾಚಾರ (${p.priceSourceNote}):\n- ಅಂದಾಜು ಮಾರಾಟ ಬೆಲೆ: **₹${p.sellingPricePerQuintal}/ಕ್ವಿಂಟಾಲ್**\n- ಒಟ್ಟು ಆದಾಯ: **₹${p.grossRevenue.toLocaleString('en-IN')}**\n- ಅಂದಾಜು ಸಾಗಾಣಿಕೆ ವೆಚ್ಚ: **₹${p.transportEstimate.toLocaleString('en-IN')}**\n- **ಅಂದಾಜು ನಿವ್ವಳ ಆದಾಯ: ₹${p.netRevenue.toLocaleString('en-IN')}**\n\nನಿಮ್ಮ ನಿಖರವಾದ ಸಾಗಾಣಿಕೆ ಅಥವಾ ಪ್ಯಾಕಿಂಗ್ ಖರ್ಚು ಇದ್ದರೆ ತಿಳಿಸಿ, ನಾನು ಮತ್ತೆ ಲೆಕ್ಕ ಹಾಕುತ್ತೇನೆ.`;
    }
    if (lang === 'hi') {
      return `**${p.quantityQuintals} क्विंटल ${p.commodity}** का अनुमानित मुनाफा (${p.priceSourceNote}):\n- अनुमानित भाव: **₹${p.sellingPricePerQuintal}/क्विंटल**\n- कुल बिक्री आय: **₹${p.grossRevenue.toLocaleString('en-IN')}**\n- अनुमानित परिवहन खर्च: **₹${p.transportEstimate.toLocaleString('en-IN')}**\n- **अनुमानित शुद्ध लाभ: ₹${p.netRevenue.toLocaleString('en-IN')}**\n\nयदि आपके पास कोई तय बिक्री भाव या सटीक किराया खर्च है, तो बताएं — मैं तुरंत दोबारा गणना कर दूँगा।`;
    }
    return `Here is an estimated net return breakdown for **${p.quantityQuintals} quintals of ${p.commodity}** (${p.priceSourceNote}):\n\n- **Price Used:** ₹${p.sellingPricePerQuintal.toLocaleString('en-IN')}/quintal\n- **Gross Revenue:** ₹${p.grossRevenue.toLocaleString('en-IN')}\n- **Estimated Transport Expense:** ₹${p.transportEstimate.toLocaleString('en-IN')}\n- **Estimated Net Return:** **₹${p.netRevenue.toLocaleString('en-IN')}**\n\nIf you have a specific buyer quote or your exact transport/loading cost, share it and I'll recalculate precisely.`;
  }

  // 7. EQUIPMENT & STORAGE
  if (intent === 'equipment_storage') {
    const mp = retrievedFacts.marketplace;
    const eqList = (mp?.equipment || [])
      .slice(0, 3)
      .map((e: any) => `- **${e.title}** (${e.village}, ${e.district}) — ₹${e.rental_price}/${e.pricing_unit}`)
      .join('\n');
    const stList = (mp?.storage || [])
      .slice(0, 2)
      .map((s: any) => `- **${s.title}** (${s.village}, ${s.district}) — ₹${s.rental_price}/${s.pricing_unit}`)
      .join('\n');

    if (lang === 'kn') {
      return `ಕೃಷಿ ಮಿತ್ರದಲ್ಲಿ ಉಪಕರಣ/ಸಂಗ್ರಹಣೆಯನ್ನು ಸುಲಭವಾಗಿ ಬಾಡಿಗೆಗೆ ಪಡೆಯಬಹುದು:\n\n${eqList ? `ಲಭ್ಯವಿರುವ ಉಪಕರಣಗಳು:\n${eqList}\n\n` : ''}${stList ? `ಲಭ್ಯವಿರುವ ಸಂಗ್ರಹಣೆ:\n${stList}\n\n` : ''}**ಬುಕ್ ಮಾಡುವುದು ಹೇಗೆ:** ಎಡಗಡೆಯ ಮೆನುವಿನಲ್ಲಿ **Equipment & Storage** ಪುಟವನ್ನು ತೆರೆಯಿರಿ, ನಿಮಗೆ ಬೇಕಾದ ದಿನಾಂಕವನ್ನು ಆಯ್ಕೆ ಮಾಡಿ ಬುಕಿಂಗ್ ವಿನಂತಿ ಕಳುಹಿಸಿ.`;
    }
    if (lang === 'hi') {
      return `आप कृषि मित्र पर उपलब्ध ट्रैक्टर और कृषि उपकरण आसानी से किराए पर ले सकते हैं:\n\n${eqList ? `उपलब्ध उपकरण:\n${eqList}\n\n` : ''}${stList ? `उपलब्ध भंडारण:\n${stList}\n\n` : ''}**बुक करने का तरीका:** **Equipment & Storage** सेक्शन खोलें, तारीख चुनें और सीधे मालिक को बुकिंग अनुरोध भेजें।`;
    }
    return `You can rent farm equipment directly through the **Equipment & Storage** marketplace in Krishi Mitra:\n\n${eqList ? `**Currently Available Nearby:**\n${eqList}\n\n` : ''}${stList ? `**Available Storage:**\n${stList}\n\n` : ''}**How to Book:** Open **Equipment & Storage** from the navigation menu, filter by your district, pick your rental dates, and send a booking request directly to the owner.`;
  }

  // 8. AGRICULTURAL QUESTION (Harvesting, crop care, Kannada crop status, etc.)
  const w = retrievedFacts.weather;
  const cropName = activeCrop || 'your crop';
  const catalog = retrievedFacts.cropGuidance?.catalog;
  const farmerRec = retrievedFacts.cropGuidance?.farmerRecord;

  if (lang === 'kn') {
    const cropNote = farmerRec
      ? `ನಿಮ್ಮ ದಾಖಲೆಯ ಪ್ರಕಾರ ${farmerRec.crop_name} (${farmerRec.crop_stage || 'ಬೆಳವಣಿಗೆ ಹಂತ'}) ದಾಖಲಾಗಿದೆ.`
      : `ನಿಮ್ಮ **${cropName}** ಬೆಳೆಯ ಬಗ್ಗೆ ತಿಳಿಸಿದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು.`;
    const weatherPart = w?.available
      ? `\n\n**${w.location}** ಹವಾಮಾನ: ಪ್ರಸ್ತುತ ${w.current.temperature}°C, ತೇವಾಂಶ ${w.current.humidity}%.`
      : '';
    return `ನಮಸ್ಕಾರ! ${cropNote}${weatherPart}\n\nನಿಖರವಾದ ಸಲಹೆ ನೀಡಲು, ದಯವಿಟ್ಟು ತಿಳಿಸಿ:\n1. ಬೆಳೆ ನಾಟಿ ಮಾಡಿ ಎಷ್ಟು ದಿನಗಳಾಗಿವೆ ಅಥವಾ ಯಾವ ಹಂತದಲ್ಲಿದೆ (ಹೂವು/ಕಾಯಿ/ಕೊಯ್ಲು)?\n2. ಎಲೆಗಳಲ್ಲಿ ಕಲೆಗಳು, ಕೀಟ ಬಾಧೆ ಅಥವಾ ನೀರಿನ ಕೊರತೆ ಏನಾದರೂ ಕಾಣಿಸುತ್ತಿದೆಯೇ?\n${activeLocation ? '' : '3. ನಿಮ್ಮ ಗ್ರಾಮ ಅಥವಾ ಜಿಲ್ಲೆ ಯಾವುದು?'}`;
  }

  if (lang === 'hi') {
    const weatherPart = w?.available
      ? `\n\n**${w.location}** का मौसम: अभी ${w.current.temperature}°C तापमान और ${w.current.humidity}% नमी है।`
      : '';
    return `नमस्ते! आपकी **${cropName}** फसल के बारे में सही सलाह देने के लिए कृपया थोड़ा और बताएं:${weatherPart}\n1. फसल अभी किस अवस्था में है (फूल, फल लगना, या पकने की अवस्था)?\n2. क्या पत्तियों या पौधों पर कोई रोग या कीट दिख रहे हैं?\n${activeLocation ? '' : '3. आपका गाँव या जिला कौन-सा है?'}`;
  }

  if (/\b(harvest|next week|this week|ಕೊಯ್ಲು|कटाई)\b/i.test(lower)) {
    const maxRain =
      w?.next5Days?.reduce((mx: number, d: any) => Math.max(mx, d.rainProbability || 0), 0) ?? 0;
    const weatherSummary = w?.available
      ? `In **${w.location}**, current conditions are **${w.current.temperature}°C** with **${w.current.humidity}% humidity**, and peak rain probability over the next 5 days is **${maxRain}%**.`
      : '';
    return `Planning your **${cropName}** harvest carefully helps protect both quality and shelf life. ${weatherSummary}\n\n${maxRain >= 55 ? 'Because rain probability rises over the coming days, avoid harvesting wet fruit and prioritize picking mature produce during dry morning hours.' : 'Upcoming conditions look relatively dry, which supports clean morning harvesting and transport.'}${catalog?.monitoring_notes ? `\n\n**Crop Tip:** ${catalog.monitoring_notes}` : ''}\n\nTo help refine the timing: **are your ${cropName.toLowerCase()} at the breaker/turning stage or already full-red ripe, and are you selling locally or transporting to a distant mandi?**`;
  }

  return `I'd be happy to help with **${cropName}**${activeLocation ? ` in **${activeLocation}**` : ''}! ${catalog?.monitoring_notes || ''}\n\nCould you share a bit more detail—such as your crop's current growth stage or what specific challenge you're noticing—so I can give tailored guidance?`;
}

// Legacy compatibility wrapper (if any older endpoint or caller invokes askKrishiAdvisor)
export async function askKrishiAdvisor(params: {
  userId?: number | null;
  question: string;
  preferredLanguage?: LanguageCode;
  locationQuery?: string;
}) {
  return processConversationalMessage({
    userId: params.userId,
    message: params.question,
    preferredLanguage: params.preferredLanguage,
    locationQuery: params.locationQuery,
  });
}
