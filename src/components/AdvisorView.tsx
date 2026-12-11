import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  CloudRain,
  Copy,
  MapPin,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeft,
  PanelLeftClose,
  Send,
  Sprout,
  Square,
  Store,
  Tractor,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { SPEECH_LANG_MAP } from '../i18n';
import type {
  AdvisorCard,
  ChatMessage,
  ConversationSummary,
  ConversationalAdvisorResponse,
  LanguageCode,
  User,
} from '../types';

interface AdvisorViewProps {
  user: User | null;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  initialQuestion?: string | null;
  onClearInitialQuestion?: () => void;
  initialConversationId?: number | null;
  onClearInitialConversationId?: () => void;
}

const STARTER_CHIPS: Record<LanguageCode, string[]> = {
  en: [
    'Hi!',
    "What is today's tomato price?",
    'Will it rain tomorrow?',
    'Should I harvest my tomatoes next week?',
    'I have 10 quintals of tomatoes.',
    'How can I rent a tractor?',
  ],
  kn: [
    'ನಮಸ್ಕಾರ!',
    'ನನ್ನ ಟೊಮೇಟೊ ಬೆಳೆ ಹೇಗಿದೆ?',
    'ನಾಳೆ ಮಳೆ ಬರುತ್ತದೆಯೇ?',
    'ಇಂದಿನ ಟೊಮೇಟೊ ಮಂಡಿ ಬೆಲೆ ಏನು?',
    'ಟ್ರ್ಯಾಕ್ಟರ್ ಬಾಡಿಗೆಗೆ ಹೇಗೆ ಪಡೆಯುವುದು?',
  ],
  hi: [
    'नमस्ते!',
    'आज टमाटर का मंडी भाव क्या है?',
    'क्या कल बारिश होगी?',
    'क्या मुझे अगले हफ्ते टमाटर की कटाई करनी चाहिए?',
    'ट्रैक्टर किराए पर कैसे लें?',
  ],
};

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#174D35]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="rounded bg-[#EEF2EC] px-1.5 py-0.5 font-mono text-xs text-[#174D35]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMessageContent({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[#202D25]">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').filter((l) => l.trim().length > 0);
        const isBulletList = lines.length > 0 && lines.every((l) => /^\s*[-*•]\s+/.test(l));
        const isNumberedList = lines.length > 0 && lines.every((l) => /^\s*\d+[.)]\s+/.test(l));

        if (isBulletList) {
          return (
            <ul key={bIdx} className="list-disc space-y-1 pl-5">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineMarkdown(line.replace(/^\s*[-*•]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        if (isNumberedList) {
          return (
            <ol key={bIdx} className="list-decimal space-y-1 pl-5">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineMarkdown(line.replace(/^\s*\d+[.)]\s+/, ''))}</li>
              ))}
            </ol>
          );
        }

        return (
          <div key={bIdx} className="space-y-1">
            {lines.map((line, lIdx) => {
              if (/^\s*[-*•]\s+/.test(line)) {
                return (
                  <div key={lIdx} className="flex gap-2 pl-1">
                    <span className="text-[#2F855A]">•</span>
                    <span>{renderInlineMarkdown(line.replace(/^\s*[-*•]\s+/, ''))}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInlineMarkdown(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

function ContextualCardView({ card }: { card: AdvisorCard }) {
  if (card.type === 'weather') {
    return (
      <div className="mt-3 rounded-xl border border-[#DCE5DA] bg-[#F7F9F4] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#174D35]">
            <CloudRain className="h-4 w-4 text-[#2F855A]" />
            <span>{card.title}</span>
          </div>
          <span className="text-[11px] font-medium text-[#718076]">
            {card.isLive ? 'Live' : 'Cached'} · {card.source}
          </span>
        </div>
        {card.current && (
          <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-[#202D25]">
            <span className="font-mono-num text-lg font-bold text-[#174D35]">{card.current.temperature}°C</span>
            <span>{card.current.condition}</span>
            <span>Humidity: {card.current.humidity}%</span>
            <span>Wind: {card.current.windSpeed} km/h</span>
          </div>
        )}
        {card.forecast?.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {card.forecast.slice(0, 5).map((d) => (
              <div key={d.date} className="rounded-lg border border-[#E2E8E1] bg-white p-2 text-[11px]">
                <p className="font-medium text-[#4A5A50]">{d.date.slice(5)}</p>
                <p className="mt-0.5 font-mono-num font-semibold text-[#202D25]">
                  {d.tempMin}° / {d.tempMax}°
                </p>
                <p className="mt-0.5 text-[#2F855A]">Rain {d.rainProbability}%</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (card.type === 'mandi') {
    return (
      <div className="mt-3 rounded-xl border border-[#DCE5DA] bg-[#F7F9F4] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#174D35]">
            <Store className="h-4 w-4 text-[#2F855A]" />
            <span>{card.title}</span>
          </div>
          <span className="text-[11px] font-medium text-[#718076]">
            {card.isLive ? 'Live APMC' : 'Reference Snapshot'}
          </span>
        </div>
        <div className="mt-2.5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCE5DA] text-[11px] text-[#718076]">
                <th className="pb-1.5 pr-3 font-medium">Mandi</th>
                <th className="pb-1.5 pr-3 font-medium">Modal</th>
                <th className="pb-1.5 pr-3 font-medium">Range</th>
                <th className="pb-1.5 font-medium text-right">Est. Net (10 qtl)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECE4]">
              {card.markets.slice(0, 4).map((m) => (
                <tr key={m.marketName}>
                  <td className="py-1.5 pr-3 font-medium text-[#202D25]">
                    {m.marketName}
                    {m.distanceKm != null && (
                      <span className="ml-1 text-[11px] text-[#718076]">({m.distanceKm} km)</span>
                    )}
                  </td>
                  <td className="py-1.5 pr-3 font-mono-num font-semibold text-[#174D35]">
                    ₹{m.modalPrice.toLocaleString('en-IN')}/qtl
                  </td>
                  <td className="py-1.5 pr-3 font-mono-num text-[#4A5A50]">
                    ₹{m.minPrice}–₹{m.maxPrice}
                  </td>
                  <td className="py-1.5 text-right font-mono-num font-semibold text-[#202D25]">
                    ₹{m.estimatedNetRevenue.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-[#718076]">{card.transparencyNote}</p>
      </div>
    );
  }

  if (card.type === 'profit') {
    return (
      <div className="mt-3 rounded-xl border border-[#DCE5DA] bg-[#F7F9F4] p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#174D35]">
          <Calculator className="h-4 w-4 text-[#2F855A]" />
          <span>{card.title}</span>
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-[#E2E8E1] bg-white p-2.5">
            <p className="text-[11px] text-[#718076]">Gross Revenue</p>
            <p className="mt-0.5 font-mono-num text-sm font-bold text-[#202D25]">
              ₹{card.grossRevenue.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8E1] bg-white p-2.5">
            <p className="text-[11px] text-[#718076]">Est. Transport</p>
            <p className="mt-0.5 font-mono-num text-sm font-bold text-[#B87B14]">
              -₹{card.transportEstimate.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-lg border border-[#2F855A]/30 bg-white p-2.5">
            <p className="text-[11px] text-[#2F855A] font-medium">Est. Net Return</p>
            <p className="mt-0.5 font-mono-num text-sm font-bold text-[#174D35]">
              ₹{card.netRevenue.toLocaleString('en-IN')}
            </p>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-[#718076]">
          {card.priceSourceNote} (₹{card.sellingPricePerQuintal.toLocaleString('en-IN')}/qtl × {card.quantityQuintals} qtl)
        </p>
      </div>
    );
  }

  if (card.type === 'marketplace') {
    return (
      <div className="mt-3 rounded-xl border border-[#DCE5DA] bg-[#F7F9F4] p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#174D35]">
          <Tractor className="h-4 w-4 text-[#2F855A]" />
          <span>{card.title}</span>
        </div>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {card.equipment.map((eq) => (
            <div key={eq.id} className="rounded-lg border border-[#E2E8E1] bg-white p-2.5 text-xs">
              <p className="font-semibold text-[#202D25]">{eq.title}</p>
              <p className="mt-0.5 text-[11px] text-[#718076]">
                {eq.village}, {eq.district}
              </p>
              <p className="mt-1 font-mono-num font-semibold text-[#174D35]">
                ₹{eq.rentalPrice.toLocaleString('en-IN')}/{eq.pricingUnit}
              </p>
            </div>
          ))}
          {card.storage.map((st) => (
            <div key={st.id} className="rounded-lg border border-[#E2E8E1] bg-white p-2.5 text-xs">
              <p className="font-semibold text-[#202D25]">{st.title}</p>
              <p className="mt-0.5 text-[11px] text-[#718076]">
                {st.village}, {st.district} · {st.capacityQuintals} qtl capacity
              </p>
              <p className="mt-1 font-mono-num font-semibold text-[#174D35]">
                ₹{st.rentalPrice.toLocaleString('en-IN')}/{st.pricingUnit}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (card.type === 'harvest_advice') {
    return (
      <div className="mt-3 rounded-xl border border-[#DCE5DA] bg-[#F7F9F4] p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[#174D35]">{card.title}</span>
          <span
            className={`font-semibold ${
              card.riskLevel === 'High'
                ? 'text-[#D9534F]'
                : card.riskLevel === 'Moderate'
                ? 'text-[#B87B14]'
                : 'text-[#2F855A]'
            }`}
          >
            Spoilage Risk: {card.riskLevel}
          </span>
        </div>
        <p className="mt-1.5 text-[#202D25]">{card.summary}</p>
        {card.warnings?.length > 0 && (
          <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-[#E5A33B]/15 p-2 text-[11px] text-[#7A520B]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{card.warnings[0]}</span>
          </div>
        )}
      </div>
    );
  }

  return null;
}

function parseSafeDate(ts: string): Date {
  const trimmed = String(ts || '').trim();
  if (!trimmed) return new Date();
  const isoLike = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const withTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(isoLike) ? isoLike : `${isoLike}Z`;
  const d = new Date(withTz);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export const AdvisorView: React.FC<AdvisorViewProps> = ({
  user,
  language,
  onLanguageChange,
  initialQuestion,
  onClearInitialQuestion,
  initialConversationId,
  onClearInitialConversationId,
}) => {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeCrop, setActiveCrop] = useState<string | null>(null);
  const [activeLocation, setActiveLocation] = useState<string | null>(null);
  const [locationOverride, setLocationOverride] = useState('');
  const [showLocationEditor, setShowLocationEditor] = useState(false);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [suggestedFollowUps, setSuggestedFollowUps] = useState<string[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [speechError, setSpeechError] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | number | null>(null);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);

  const recognitionRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) setSpeechSupported(false);

    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const loadConversations = async () => {
    if (!user) {
      setConversations([]);
      return;
    }
    try {
      const res = await apiFetch<{ conversations: ConversationSummary[] }>('/api/advisor/conversations');
      setConversations(res.conversations || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadConversations();
  }, [user?.id]);

  const openConversation = async (convId: number) => {
    try {
      const res = await apiFetch<{ conversation: ConversationSummary; messages: ChatMessage[] }>(
        `/api/advisor/conversations/${convId}`
      );
      setActiveConversationId(res.conversation.id);
      setActiveCrop(res.conversation.active_crop || null);
      setActiveLocation(res.conversation.active_location || null);
      setMessages(res.messages || []);
      setSuggestedFollowUps([]);
      setSidebarOpen(false);
      setErrorBanner('');
    } catch (err: any) {
      setErrorBanner(err.message || 'Could not load conversation.');
    }
  };

  const startNewChat = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    setActiveConversationId(null);
    setMessages([]);
    setActiveCrop(null);
    setActiveLocation(null);
    setSuggestedFollowUps([]);
    setErrorBanner('');
    setSidebarOpen(false);
    textareaRef.current?.focus();
  };

  const deleteConversation = async (e: React.MouseEvent, convId: number) => {
    e.stopPropagation();
    try {
      await apiFetch(`/api/advisor/conversations/${convId}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        startNewChat();
      }
    } catch {
      // ignore
    }
  };

  const speakMessage = (msgId: string | number, text: string, msgLang: LanguageCode) => {
    if (!('speechSynthesis' in window)) return;
    if (speakingId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const plain = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
    const utter = new SpeechSynthesisUtterance(plain);
    utter.lang = SPEECH_LANG_MAP[msgLang || language];
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msgId);
    window.speechSynthesis.speak(utter);
  };

  const sendMessage = async (textOverride?: string) => {
    const clean = (textOverride ?? input).trim();
    if (!clean || sending) return;

    setErrorBanner('');
    const tempUserId = `temp-u-${Date.now()}`;
    const optimisticUser: ChatMessage = {
      id: tempUserId,
      conversationId: activeConversationId,
      role: 'user',
      content: clean,
      language,
      createdAt: new Date().toISOString(),
    };

    const historyForGuest = !user
      ? messages.slice(-12).map((m) => ({
          role: m.role,
          content: m.content,
          intent: m.intent,
        }))
      : undefined;

    setMessages((prev) => [...prev, optimisticUser]);
    if (!textOverride) {
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
    setSending(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await apiFetch<ConversationalAdvisorResponse>('/api/advisor/ask', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: activeConversationId,
          message: clean,
          language,
          locationQuery: locationOverride.trim() || undefined,
          history: historyForGuest,
          activeCrop,
          activeLocation,
        }),
      });

      if (res.conversationId) {
        setActiveConversationId(res.conversationId);
      }
      setActiveCrop(res.activeCrop);
      setActiveLocation(res.activeLocation);
      setSuggestedFollowUps(res.suggestedFollowUps || []);

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempUserId),
        res.userMessage,
        res.assistantMessage,
      ]);

      if (user) {
        loadConversations();
      }

      if (autoSpeak && res.assistantMessage?.content) {
        speakMessage(
          res.assistantMessage.id,
          res.assistantMessage.content,
          res.assistantMessage.language
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setErrorBanner('Response cancelled.');
      } else {
        setErrorBanner(err?.message || 'Unable to get a response right now. Please try again.');
      }
    } finally {
      setSending(false);
      abortControllerRef.current = null;
    }
  };

  useEffect(() => {
    if (initialQuestion && initialQuestion.trim()) {
      const q = initialQuestion.trim();
      onClearInitialQuestion?.();
      sendMessage(q);
    }
  }, [initialQuestion]);

  useEffect(() => {
    if (initialConversationId && user) {
      const id = initialConversationId;
      onClearInitialConversationId?.();
      openConversation(id);
    }
  }, [initialConversationId, user?.id]);

  const stopGenerating = () => {
    abortControllerRef.current?.abort();
    setSending(false);
  };

  const startListening = () => {
    setSpeechError('');
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      setSpeechError('Voice recognition is unavailable in this browser. Please type your message.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = SPEECH_LANG_MAP[language];
      rec.interimResults = true;
      rec.continuous = false;

      rec.onstart = () => setIsListening(true);
      rec.onresult = (event: any) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInput(transcript);
      };
      rec.onerror = (event: any) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setSpeechError('Microphone permission denied. Allow microphone access or type below.');
        } else {
          setSpeechError(`Voice input paused (${event.error}). You can edit or type your message.`);
        }
      };
      rec.onend = () => setIsListening(false);

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
      setSpeechError('Could not start microphone capture.');
    }
  };

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  };

  const copyMessage = async (msgId: string | number, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const starterChips = STARTER_CHIPS[language] || STARTER_CHIPS.en;

  return (
    <div className="relative flex h-[calc(100vh-11.5rem)] min-h-[540px] overflow-hidden rounded-2xl border border-[#DCE5DA] bg-white">
      {/* Conversation History Sidebar (Desktop toggle / Mobile overlay) */}
      {sidebarOpen && (
        <aside className="absolute inset-y-0 left-0 z-20 flex w-72 flex-col border-r border-[#E2E8E1] bg-[#F7F9F4] md:static">
          <div className="flex items-center justify-between border-b border-[#E2E8E1] px-4 py-3">
            <button
              type="button"
              onClick={startNewChat}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#174D35] px-3 py-2 text-xs font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="ml-2 rounded-lg p-1.5 text-[#4A5A50] hover:bg-[#E8EFE6] md:hidden cursor-pointer"
              aria-label="Close chat history"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
            {!user ? (
              <p className="p-3 text-xs text-[#718076] leading-relaxed">
                You are chatting in guest mode. Sign in to save multiple conversations and switch between past chats.
              </p>
            ) : conversations.length === 0 ? (
              <p className="p-3 text-xs text-[#718076]">
                Your saved conversations will appear here as soon as you start chatting.
              </p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => openConversation(conv.id)}
                  className={`group flex cursor-pointer items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    activeConversationId === conv.id
                      ? 'bg-[#174D35] text-white'
                      : 'text-[#202D25] hover:bg-[#EAEFE8]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">{conv.title}</p>
                    <p
                      className={`mt-0.5 truncate text-[11px] ${
                        activeConversationId === conv.id ? 'text-white/75' : 'text-[#718076]'
                      }`}
                    >
                      {conv.last_message_preview || 'Empty conversation'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => deleteConversation(e, conv.id)}
                    aria-label="Delete conversation"
                    className={`rounded p-1 opacity-70 hover:opacity-100 cursor-pointer ${
                      activeConversationId === conv.id ? 'hover:bg-white/15' : 'hover:bg-[#DCE5DA]'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* Main Chat Column */}
      <div className="flex flex-1 flex-col min-w-0 bg-[#F7F9F4]/40">
        {/* Branded Chat Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E1] bg-[#174D35] px-4 py-3 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle conversation history"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
            </button>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2F855A] text-white">
              <Sprout className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold truncate">Krishi Mitra AI</h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A3C96C]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#A3C96C]" />
                  Online
                </span>
              </div>
              <p className="text-[11px] text-white/75 truncate">
                Your conversational agricultural companion
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onLanguageChange(code)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  language === code
                    ? 'bg-white text-[#174D35]'
                    : 'bg-white/10 text-white/90 hover:bg-white/20'
                }`}
              >
                {code === 'en' ? 'EN' : code === 'kn' ? 'ಕನ್ನಡ' : 'हिन्दी'}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setAutoSpeak((v) => !v)}
              title={autoSpeak ? 'Auto-speak replies: ON' : 'Auto-speak replies: OFF'}
              className={`flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium cursor-pointer ${
                autoSpeak ? 'bg-[#A3C96C] text-[#174D35]' : 'bg-white/10 text-white/90 hover:bg-white/20'
              }`}
            >
              {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{autoSpeak ? 'Voice On' : 'Voice'}</span>
            </button>

            <button
              type="button"
              onClick={startNewChat}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          </div>
        </header>

        {/* Scrollable Chat Thread */}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 space-y-5">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#174D35] text-white">
                <Sprout className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-[#174D35]">
                {language === 'kn'
                  ? 'ನಮಸ್ಕಾರ! ಕೃಷಿ ಮಿತ್ರಕ್ಕೆ ಸ್ವಾಗತ'
                  : language === 'hi'
                  ? 'नमस्ते! कृषि मित्र में आपका स्वागत है'
                  : 'Hello! How can I help on your farm today?'}
              </h3>
              <p className="mt-2 max-w-lg text-sm text-[#4A5A50]">
                {language === 'kn'
                  ? 'ಬೆಳೆ ಸಲಹೆ, ಹವಾಮಾನ, ಮಂಡಿ ಬೆಲೆಗಳು, ನಿವ್ವಳ ಲಾಭ ಅಥವಾ ಟ್ರ್ಯಾಕ್ಟರ್ ಬಾಡಿಗೆ ಬಗ್ಗೆ ಕನ್ನಡ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಕೇಳಿ.'
                  : language === 'hi'
                  ? 'फसल देखभाल, मौसम, मंडी भाव, शुद्ध लाभ या ट्रैक्टर किराए के बारे में हिंदी, कन्नड़ या अंग्रेज़ी में पूछें।'
                  : 'Chat naturally in English, Kannada, or Hindi. I remember your crop and location across turns and fetch weather, mandi prices, or equipment listings only when relevant.'}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {starterChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendMessage(chip)}
                    className="rounded-xl border border-[#CBD6CA] bg-white px-3.5 py-2 text-xs font-medium text-[#174D35] hover:border-[#2F855A] hover:bg-[#EFF4ED] transition-colors cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#174D35] text-white">
                        <Sprout className="h-4 w-4" />
                      </div>
                    )}

                    <div className={`max-w-[85%] sm:max-w-[80%] ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
                      {isUser ? (
                        <div className="rounded-2xl rounded-br-sm bg-[#174D35] px-4 py-2.5 text-sm leading-relaxed text-white">
                          {msg.content}
                        </div>
                      ) : (
                        <div className="w-full rounded-2xl rounded-bl-sm border border-[#DCE5DA] bg-white px-4 py-3.5">
                          <FormattedMessageContent text={msg.content} />

                          {msg.cards && msg.cards.length > 0 && (
                            <div className="space-y-2">
                              {msg.cards.map((card, cIdx) => (
                                <ContextualCardView key={cIdx} card={card} />
                              ))}
                            </div>
                          )}

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2EC] pt-2.5 text-[11px] text-[#718076]">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => speakMessage(msg.id, msg.content, msg.language)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-[#174D35] hover:bg-[#EFF4ED] cursor-pointer"
                              >
                                {speakingId === msg.id ? (
                                  <VolumeX className="h-3.5 w-3.5" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" />
                                )}
                                <span>{speakingId === msg.id ? 'Stop' : 'Read Aloud'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => copyMessage(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-[#4A5A50] hover:bg-[#EFF4ED] cursor-pointer"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="h-3.5 w-3.5 text-[#2F855A]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                            {msg.sources && msg.sources.length > 0 && (
                              <span className="truncate max-w-xs">
                                {msg.sources.join(' · ')}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      <span className="mt-1 px-1 text-[10px] text-[#718076]">
                        {parseSafeDate(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#174D35] text-white">
                    <Sprout className="h-4 w-4" />
                  </div>
                  <div className="rounded-2xl rounded-bl-sm border border-[#DCE5DA] bg-white px-4 py-3 text-sm text-[#4A5A50]">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex gap-1">
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[#2F855A]" style={{ animationDelay: '0ms' }} />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[#2F855A]" style={{ animationDelay: '150ms' }} />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[#2F855A]" style={{ animationDelay: '300ms' }} />
                      </span>
                      <span className="text-xs text-[#718076]">Thinking...</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Bottom Composer & Follow-Ups */}
        <div className="border-t border-[#E2E8E1] bg-white px-4 py-3 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-2.5">
            {errorBanner && (
              <div className="rounded-lg bg-[#D9534F]/10 px-3 py-2 text-xs text-[#B33935]">
                {errorBanner}
              </div>
            )}

            {speechError && (
              <div className="rounded-lg bg-[#E5A33B]/15 px-3 py-1.5 text-xs text-[#7A520B]">
                {speechError}
              </div>
            )}

            {/* Suggested follow-ups after assistant response */}
            {messages.length > 0 && suggestedFollowUps.length > 0 && !sending && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {suggestedFollowUps.map((sq) => (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => sendMessage(sq)}
                    className="shrink-0 rounded-lg border border-[#CBD6CA] bg-[#F7F9F4] px-3 py-1.5 text-xs font-medium text-[#174D35] hover:bg-[#E8EFE6] cursor-pointer"
                  >
                    {sq}
                  </button>
                ))}
              </div>
            )}

            {/* Active context bar & location selector */}
            {(activeCrop || activeLocation || showLocationEditor) && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#4A5A50]">
                {activeCrop && (
                  <span className="rounded-md bg-[#EFF4ED] px-2 py-0.5 font-medium text-[#174D35]">
                    Crop: {activeCrop}
                  </span>
                )}
                {activeLocation && (
                  <span className="rounded-md bg-[#EFF4ED] px-2 py-0.5 font-medium text-[#174D35]">
                    Location: {activeLocation}
                  </span>
                )}
                {showLocationEditor ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={locationOverride}
                      onChange={(e) => setLocationOverride(e.target.value)}
                      placeholder="Set village / district..."
                      className="rounded-md border border-[#CBD6CA] px-2 py-0.5 text-xs text-[#202D25] focus:border-[#174D35] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLocationEditor(false)}
                      className="text-[#174D35] font-semibold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowLocationEditor(true)}
                    className="inline-flex items-center gap-1 text-[#718076] hover:text-[#174D35] cursor-pointer"
                  >
                    <MapPin className="h-3 w-3" />
                    <span>{locationOverride || 'Set location'}</span>
                  </button>
                )}
              </div>
            )}

            {isListening && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#D9534F]">
                <div className="flex h-4 items-center gap-1">
                  {[0, 1, 2, 3, 4].map((b) => (
                    <span
                      key={b}
                      style={{ animationDelay: `${b * 120}ms` }}
                      className="km-voice-bar inline-block h-3.5 w-1 rounded-full bg-[#D9534F]"
                    />
                  ))}
                </div>
                <span>Listening ({SPEECH_LANG_MAP[language]})... tap mic to stop</span>
              </div>
            )}

            <div className="flex items-end gap-2 rounded-2xl border border-[#CBD6CA] bg-[#F7F9F4] p-2 focus-within:border-[#174D35] focus-within:bg-white">
              {!showLocationEditor && !activeCrop && !activeLocation && (
                <button
                  type="button"
                  onClick={() => setShowLocationEditor(true)}
                  title="Set farm location context"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#4A5A50] hover:bg-[#EAEFE8] cursor-pointer"
                >
                  <MapPin className="h-4 w-4" />
                </button>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={
                  language === 'kn'
                    ? 'ನಿಮ್ಮ ಕೃಷಿ ಪ್ರಶ್ನೆಯನ್ನು ಇಲ್ಲಿ ಕೇಳಿ...'
                    : language === 'hi'
                    ? 'खेती से जुड़ा कोई भी सवाल पूछें...'
                    : 'Ask anything about your farming...'
                }
                className="max-h-32 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-[#202D25] placeholder:text-[#718076] focus:outline-none"
              />

              <button
                type="button"
                onClick={isListening ? stopListening : startListening}
                disabled={!speechSupported && !isListening}
                title={
                  speechSupported
                    ? isListening
                      ? 'Stop microphone'
                      : `Speak (${SPEECH_LANG_MAP[language]})`
                    : 'Voice recognition unavailable in this browser'
                }
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  isListening
                    ? 'bg-[#D9534F] text-white'
                    : 'text-[#174D35] hover:bg-[#EAEFE8] disabled:opacity-40'
                }`}
              >
                {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>

              {sending ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  aria-label="Stop response"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D9534F] text-white hover:bg-[#B33935] cursor-pointer"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#174D35] text-white hover:bg-[#123D2A] disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
