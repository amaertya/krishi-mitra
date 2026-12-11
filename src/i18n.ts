import type { LanguageCode } from './types';

export const SPEECH_LANG_MAP: Record<LanguageCode, string> = {
  en: 'en-IN',
  kn: 'kn-IN',
  hi: 'hi-IN',
};

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: 'English',
  kn: 'ಕನ್ನಡ (Kannada)',
  hi: 'हिन्दी (Hindi)',
};

export const UI_STRINGS: Record<
  LanguageCode,
  {
    greetingMorning: string;
    greetingAfternoon: string;
    greetingEvening: string;
    dashboardSub: string;
    askHeading: string;
    askSub: string;
    askPlaceholder: string;
    askButton: string;
    listeningLabel: string;
    suggestedTitle: string;
    suggestedQuestions: string[];
    nav: {
      dashboard: string;
      advisor: string;
      mandi: string;
      weather: string;
      crops: string;
      marketplace: string;
      map: string;
      myFarm: string;
      notifications: string;
      profile: string;
      admin: string;
    };
  }
> = {
  en: {
    greetingMorning: 'Namaskara! Good morning.',
    greetingAfternoon: 'Namaskara! Good afternoon.',
    greetingEvening: 'Namaskara! Good evening.',
    dashboardSub: 'Here is your farming intelligence for today.',
    askHeading: 'Ask Your Krishi Advisor',
    askSub: 'Speak naturally in Kannada, Hindi or English.',
    askPlaceholder: 'Ask about harvest timing, mandi prices, rainfall, or equipment rentals...',
    askButton: 'Ask Advisor',
    listeningLabel: 'Listening... speak clearly',
    suggestedTitle: 'Suggested questions',
    suggestedQuestions: [
      'Should I harvest my tomatoes this week?',
      'Which mandi offers the best onion price?',
      'Will it rain in the next three days?',
      'Is it better to sell today or wait?',
      'Where can I rent a tractor?',
    ],
    nav: {
      dashboard: 'Dashboard',
      advisor: 'AI Krishi Advisor',
      mandi: 'Mandi Prices',
      weather: 'Weather Intelligence',
      crops: 'Crop Intelligence',
      marketplace: 'Equipment & Storage',
      map: 'Agricultural Map',
      myFarm: 'My Farm',
      notifications: 'Alerts & Notifications',
      profile: 'Profile & Settings',
      admin: 'Admin Panel',
    },
  },
  kn: {
    greetingMorning: 'ನಮಸ್ಕಾರ! ಶುಭೋದಯ.',
    greetingAfternoon: 'ನಮಸ್ಕಾರ! ಶುಭ ಮಧ್ಯಾಹ್ನ.',
    greetingEvening: 'ನಮಸ್ಕಾರ! ಶುಭ ಸಂಜೆ.',
    dashboardSub: 'ಇಂದಿನ ನಿಮ್ಮ ಕೃಷಿ ಮಾಹಿತಿ ಮತ್ತು ಸಲಹೆಗಳು ಇಲ್ಲಿವೆ.',
    askHeading: 'ನಿಮ್ಮ ಕೃಷಿ ಸಲಹೆಗಾರರನ್ನು ಕೇಳಿ',
    askSub: 'ಕನ್ನಡ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಸಹಜವಾಗಿ ಮಾತನಾಡಿ.',
    askPlaceholder: 'ಬೆಳೆ ಕೊಯ್ಲು, ಮಂಡಿ ಬೆಲೆ, ಮಳೆ ಅಥವಾ ಟ್ರ್ಯಾಕ್ಟರ್ ಬಾಡಿಗೆ ಬಗ್ಗೆ ಕೇಳಿ...',
    askButton: 'ಸಲಹೆ ಪಡೆಯಿರಿ',
    listeningLabel: 'ಆಲಿಸಲಾಗುತ್ತಿದೆ... ಸ್ಪಷ್ಟವಾಗಿ ಮಾತನಾಡಿ',
    suggestedTitle: 'ಸೂಚಿತ ಪ್ರಶ್ನೆಗಳು',
    suggestedQuestions: [
      'ಮುಂದಿನ ವಾರ ಟೊಮೇಟೊ ಕೊಯ್ಲು ಮಾಡಬಹುದಾ?',
      'ಯಾವ ಮಂಡಿಯಲ್ಲಿ ಈರುಳ್ಳಿಗೆ ಉತ್ತಮ ಬೆಲೆ ಇದೆ?',
      'ಮುಂದಿನ ಮೂರು ದಿನಗಳಲ್ಲಿ ಮಳೆ ಬರುತ್ತದೆಯೇ?',
      'ಇಂದು ಮಾರಾಟ ಮಾಡುವುದು ಉತ್ತಮವೇ ಅಥವಾ ಕಾಯುವುದೇ?',
      'ಹತ್ತಿರದಲ್ಲಿ ಟ್ರ್ಯಾಕ್ಟರ್ ಬಾಡಿಗೆಗೆ ಎಲ್ಲಿ ಸಿಗುತ್ತದೆ?',
    ],
    nav: {
      dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      advisor: 'AI ಕೃಷಿ ಸಲಹೆಗಾರ',
      mandi: 'ಮಂಡಿ ಬೆಲೆಗಳು',
      weather: 'ಹವಾಮಾನ ಮಾಹಿತಿ',
      crops: 'ಬೆಳೆ ಮಾಹಿತಿ',
      marketplace: 'ಉಪಕರಣ ಮತ್ತು ಸಂಗ್ರಹಣೆ',
      map: 'ಕೃಷಿ ನಕ್ಷೆ',
      myFarm: 'ನನ್ನ ಕೃಷಿ ಭೂಮಿ',
      notifications: 'ಸೂಚನೆಗಳು',
      profile: 'ಪ್ರೊಫೈಲ್ ಮತ್ತು ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
      admin: 'ನಿರ್ವಾಹಕ ಫಲಕ',
    },
  },
  hi: {
    greetingMorning: 'नमस्ते! सुप्रभात।',
    greetingAfternoon: 'नमस्ते! शुभ दोपहर।',
    greetingEvening: 'नमस्ते! शुभ संध्या।',
    dashboardSub: 'आज के लिए आपकी खेती और मंडी की जानकारी यहाँ है।',
    askHeading: 'अपने कृषि सलाहकार से पूछें',
    askSub: 'कन्नड़, हिंदी या अंग्रेज़ी में स्वाभाविक रूप से बोलें।',
    askPlaceholder: 'कटाई के समय, मंडी भाव, बारिश या ट्रैक्टर किराए के बारे में पूछें...',
    askButton: 'सलाह लें',
    listeningLabel: 'सुन रहे हैं... स्पष्ट बोलें',
    suggestedTitle: 'सुझाए गए प्रश्न',
    suggestedQuestions: [
      'क्या मुझे इस सप्ताह टमाटर की कटाई करनी चाहिए?',
      'किस मंडी में प्याज का सबसे अच्छा भाव मिल रहा है?',
      'क्या अगले तीन दिनों में बारिश होगी?',
      'आज बेचना बेहतर है या थोड़ा इंतजार करना?',
      'पास में ट्रैक्टर किराए पर कहाँ मिलेगा?',
    ],
    nav: {
      dashboard: 'डैशबोर्ड',
      advisor: 'AI कृषि सलाहकार',
      mandi: 'मंडी भाव',
      weather: 'मौसम जानकारी',
      crops: 'फसल प्रबंधन',
      marketplace: 'उपकरण और भंडारण',
      map: 'कृषि मानचित्र',
      myFarm: 'मेरा खेत',
      notifications: 'अलर्ट और सूचनाएं',
      profile: 'प्रोफ़ाइल और सेटिंग्स',
      admin: 'एडमिन पैनल',
    },
  },
};

export function getGreetingForHour(lang: LanguageCode): string {
  const hr = new Date().getHours();
  const dict = UI_STRINGS[lang] || UI_STRINGS.en;
  if (hr < 12) return dict.greetingMorning;
  if (hr < 17) return dict.greetingAfternoon;
  return dict.greetingEvening;
}
