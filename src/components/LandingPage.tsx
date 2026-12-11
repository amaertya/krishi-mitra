import React from 'react';
import {
  ArrowRight,
  CloudRain,
  Mic,
  ShieldCheck,
  Sprout,
  Store,
  Tractor,
  TrendingUp,
} from 'lucide-react';
import type { AppPage } from '../types';

interface LandingPageProps {
  onNavigate: (page: AppPage) => void;
  onExplorePreview: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate, onExplorePreview }) => {
  return (
    <div className="min-h-screen bg-[#F7F9F4] text-[#202D25]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8E1] bg-[#F7F9F4]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-5 py-4 lg:px-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#174D35] whitespace-nowrap shrink-0"
          >
            Krishi Mitra
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5A50]">
            <a href="#features" className="hover:text-[#174D35] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#174D35] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#trust" className="hover:text-[#174D35] transition-colors whitespace-nowrap shrink-0">
              Market Data
            </a>
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="hover:text-[#174D35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="rounded-lg bg-[#174D35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123D2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="mx-auto max-w-7xl px-5 pt-10 pb-16 lg:px-8 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-sm font-medium text-[#2F855A]">
              Your Intelligent Agricultural Companion · Better Farming. Smarter Decisions. Higher Returns.
            </p>
            <h1
              className="mt-4 font-display font-bold tracking-tight text-[#174D35]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', lineHeight: 1.1 }}
            >
              Smarter Farming Starts With Better Information.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#4A5A50] lg:text-lg">
              Get hyper-local mandi prices, intelligent weather insights, agricultural recommendations, and equipment
              rental opportunities — all in one place.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#174D35] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#123D2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-lg border border-[#CBD6CA] bg-white px-6 py-3.5 text-sm font-semibold text-[#202D25] hover:bg-[#EFF4ED] transition-colors whitespace-nowrap shrink-0"
              >
                Explore Features
              </a>
              <button
                type="button"
                onClick={onExplorePreview}
                className="text-sm font-medium text-[#2F855A] underline underline-offset-4 hover:text-[#174D35] whitespace-nowrap cursor-pointer"
              >
                Explore Live Tools
              </button>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-[#E2E8E1] pt-6">
              <div>
                <p className="font-mono-num text-xl font-bold text-[#174D35]">3 Languages</p>
                <p className="mt-1 text-xs text-[#718076]">Kannada, Hindi & English voice</p>
              </div>
              <div>
                <p className="font-mono-num text-xl font-bold text-[#174D35]">7-Day</p>
                <p className="mt-1 text-xs text-[#718076]">Open-Meteo hyper-local forecast</p>
              </div>
              <div>
                <p className="font-mono-num text-xl font-bold text-[#174D35]">APMC</p>
                <p className="mt-1 text-xs text-[#718076]">Net profit market comparison</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl border border-[#DCE5DA] bg-[#174D35]">
              <img
                src="/src/assets/images/hero_indian_farm_1796970375744.jpg"
                alt="Indian farmer inspecting healthy tomato and onion fields in Karnataka using mobile intelligence"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <p className="text-xs font-medium text-[#A3C96C]">
                  Voice-First Decision Support · Kolar & Rural APMC Network
                </p>
                <p className="mt-1 text-sm font-medium text-white/95">
                  Connects your crop stage, 7-day rainfall window, spoilage risk, and net mandi returns in one conversation.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights - Asymmetric Bento */}
      <section id="features" className="border-t border-[#E2E8E1] bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#174D35] lg:text-3xl">
              Practical intelligence built for real farm decisions
            </h2>
            <p className="mt-3 text-base text-[#718076]">
              Every module shares your selected village, cultivated crops, weather risk, and market costs so guidance stays grounded.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-6">
            <div className="md:col-span-3 rounded-xl border border-[#E2E8E1] bg-[#F7F9F4] p-7">
              <Mic className="w-6 h-6 text-[#174D35]" />
              <h3 className="mt-4 font-display text-lg font-semibold text-[#202D25]">
                AI Voice Agricultural Assistant
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5A50]">
                Speak or type in Kannada (kn-IN), Hindi (hi-IN), or English (en-IN). Questions automatically pull live
                weather forecasts, mandi prices, and your active farm crops before generating advice.
              </p>
            </div>

            <div className="md:col-span-3 rounded-xl border border-[#E2E8E1] bg-[#F7F9F4] p-7">
              <Store className="w-6 h-6 text-[#174D35]" />
              <h3 className="mt-4 font-display text-lg font-semibold text-[#202D25]">
                Live Mandi Intelligence
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5A50]">
                Compare APMC modal prices in ₹/quintal, inspect genuine historical price records with Chart.js, and check
                whether live data.gov.in feeds or reference snapshots are active.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-[#E2E8E1] bg-white p-6">
              <CloudRain className="w-5 h-5 text-[#2F855A]" />
              <h3 className="mt-3 font-display text-base font-semibold text-[#202D25]">
                Hyper-Local Weather Forecasts
              </h3>
              <p className="mt-2 text-sm text-[#718076]">
                Open-Meteo 7-day forecasts mapped to your village, district, or PIN code with clear agricultural actions.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-[#E2E8E1] bg-white p-6">
              <Sprout className="w-5 h-5 text-[#2F855A]" />
              <h3 className="mt-3 font-display text-base font-semibold text-[#202D25]">
                Crop Spoilage Risk Alerts
              </h3>
              <p className="mt-2 text-sm text-[#718076]">
                Rule-based temperature, humidity, and rain exposure warnings tailored to crop perishability and harvest dates.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-[#E2E8E1] bg-white p-6">
              <Tractor className="w-5 h-5 text-[#2F855A]" />
              <h3 className="mt-3 font-display text-base font-semibold text-[#202D25]">
                Agricultural Equipment Marketplace
              </h3>
              <p className="mt-2 text-sm text-[#718076]">
                Discover nearby tractors, harvesters, power tillers, and cold or grain storage with real owner-approved booking requests.
              </p>
            </div>

            <div className="md:col-span-6 rounded-xl border border-[#E2E8E1] bg-[#174D35] p-7 text-white flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-medium text-[#A3C96C]">
                  <TrendingUp className="w-4 h-4" />
                  <span>Smart Selling Recommendations & Net Profit Calculator</span>
                </div>
                <h3 className="mt-2 font-display text-xl font-semibold">
                  Calculate true net return after transport, loading, and packaging
                </h3>
                <p className="mt-1.5 text-sm text-white/80">
                  A higher mandi quote does not always yield higher cash in hand. Compare two or more markets side-by-side with your exact expenses.
                </p>
              </div>
              <button
                type="button"
                onClick={onExplorePreview}
                className="rounded-lg bg-[#A3C96C] px-5 py-3 text-sm font-semibold text-[#174D35] hover:bg-[#b5d682] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Profit Calculator
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#174D35] lg:text-3xl">
            How Krishi Mitra works
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="border-t border-[#CBD6CA] pt-6">
              <p className="font-mono-num text-sm font-semibold text-[#2F855A]">01. Share Your Context</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-[#202D25]">
                Tell Krishi Mitra about your farming needs
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#718076]">
                Set your village, PIN code, cultivated crops, and preferred language — or speak directly into the Krishi Advisor.
              </p>
            </div>
            <div className="border-t border-[#CBD6CA] pt-6">
              <p className="font-mono-num text-sm font-semibold text-[#2F855A]">02. Analyze Real Signals</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-[#202D25]">
                Get insights using weather and market information
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#718076]">
                We cross-check 7-day rainfall and humidity forecasts with available APMC modal prices and historical arrival trends.
              </p>
            </div>
            <div className="border-t border-[#CBD6CA] pt-6">
              <p className="font-mono-num text-sm font-semibold text-[#2F855A]">03. Act With Confidence</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-[#202D25]">
                Make better agricultural decisions
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#718076]">
                Schedule harvest windows, calculate net market earnings, or book nearby harvesters and cold storage before weather turns.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Transparency */}
      <section id="trust" className="border-t border-[#E2E8E1] bg-white py-14">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="rounded-xl border border-[#E2E8E1] bg-[#F7F9F4] p-7 lg:p-9">
            <div className="flex items-start gap-4">
              <ShieldCheck className="w-6 h-6 text-[#174D35] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[#202D25]">
                  Data Transparency & Advisory Responsibility
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#4A5A50]">
                  Weather forecasts are retrieved from Open-Meteo and attributed with retrieval timestamps. Market prices are
                  sourced from official Agmarknet / data.gov.in APMC feeds when configured, or clearly labeled demonstration
                  snapshots when live market feeds are inaccessible. All AI and rule-based recommendations are decision-support
                  estimates — not guaranteed market or weather outcomes.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="rounded-lg bg-[#174D35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#123D2A] transition-colors cursor-pointer"
                  >
                    Create Farmer Account
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('login')}
                    className="rounded-lg border border-[#CBD6CA] bg-white px-5 py-2.5 text-sm font-semibold text-[#202D25] hover:bg-[#EFF4ED] transition-colors cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#E2E8E1] bg-[#F7F9F4] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-5 text-xs text-[#718076] sm:flex-row sm:items-center lg:px-8">
          <p className="font-medium text-[#202D25]">Krishi Mitra · Better Farming. Smarter Decisions. Higher Returns.</p>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onNavigate('login')} className="hover:text-[#174D35] cursor-pointer">
              Farmer Login
            </button>
            <button type="button" onClick={() => onNavigate('register')} className="hover:text-[#174D35] cursor-pointer">
              Register
            </button>
            <button type="button" onClick={onExplorePreview} className="hover:text-[#174D35] cursor-pointer">
              Open Dashboard
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
