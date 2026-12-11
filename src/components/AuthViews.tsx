import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Sprout } from 'lucide-react';
import { apiFetch, setMemoryToken } from '../lib/api';
import type { AppPage, LanguageCode, User } from '../types';

const COMMON_CROPS = ['Tomato', 'Onion', 'Potato', 'Ragi', 'Maize', 'Paddy', 'Groundnut', 'Chilli', 'Cotton', 'Tur Dal'];
const INDIAN_STATES = [
  'Karnataka',
  'Maharashtra',
  'Andhra Pradesh',
  'Telangana',
  'Tamil Nadu',
  'Madhya Pradesh',
  'Uttar Pradesh',
  'Punjab',
  'Gujarat',
  'Rajasthan',
];

interface AuthViewsProps {
  mode: 'login' | 'register';
  onNavigate: (page: AppPage) => void;
  onAuthSuccess: (user: User) => void;
}

export const AuthViews: React.FC<AuthViewsProps> = ({ mode, onNavigate, onAuthSuccess }) => {
  const [subMode, setSubMode] = useState<'login' | 'register' | 'forgot'>(mode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Login fields
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [stateName, setStateName] = useState('Karnataka');
  const [district, setDistrict] = useState('Kolar');
  const [village, setVillage] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [farmSize, setFarmSize] = useState('');
  const [selectedCrops, setSelectedCrops] = useState<string[]>(['Tomato', 'Ragi']);

  // Reset flow
  const [resetCode, setResetCode] = useState('');
  const [issuedCodePreview, setIssuedCodePreview] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const toggleCrop = (crop: string) => {
    setSelectedCrops((prev) => (prev.includes(crop) ? prev.filter((c) => c !== crop) : [...prev, crop]));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ contact, password }),
      });
      setMemoryToken(data.token);
      onAuthSuccess(data.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ user: User; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          contact,
          password,
          preferred_language: language,
          state: stateName,
          district,
          village,
          pin_code: pinCode,
          primary_crops: selectedCrops,
          farm_size: farmSize ? Number(farmSize) : null,
        }),
      });
      setMemoryToken(data.token);
      onAuthSuccess(data.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const data = await apiFetch<{ message?: string; inAppResetNotice?: string; verificationCode?: string }>(
        '/api/auth/forgot-password',
        { method: 'POST', body: JSON.stringify({ contact }) }
      );
      setInfoMsg(data.inAppResetNotice || data.message || 'Verification issued.');
      if (data.verificationCode) setIssuedCodePreview(data.verificationCode);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ contact, code: resetCode, new_password: newPassword }),
      });
      setInfoMsg(data.message);
      setIssuedCodePreview('');
      setSubMode('login');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9F4] px-4 py-8 flex flex-col justify-center">
      <div className="mx-auto w-full max-w-xl">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#4A5A50] hover:text-[#174D35] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Krishi Mitra Home</span>
        </button>

        <div className="rounded-2xl border border-[#DCE5DA] bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#174D35] text-white">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#174D35]">
                {subMode === 'login' && 'Sign in to Krishi Mitra'}
                {subMode === 'register' && 'Create Farmer Account'}
                {subMode === 'forgot' && 'Reset Your Password'}
              </h1>
              <p className="text-xs text-[#718076]">
                {subMode === 'login' && 'Access your saved mandi markets, crop alerts, and AI voice advisor.'}
                {subMode === 'register' && 'Set your village, crops, and language for personalized agricultural insights.'}
                {subMode === 'forgot' && 'Verify your mobile number or email to set a new password.'}
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-lg border border-[#D9534F]/30 bg-[#D9534F]/10 px-4 py-3 text-sm text-[#B33935]">
              {error}
            </div>
          )}
          {infoMsg && (
            <div className="mt-5 rounded-lg border border-[#2F855A]/30 bg-[#2F855A]/10 px-4 py-3 text-sm text-[#174D35]">
              <p>{infoMsg}</p>
              {issuedCodePreview && (
                <p className="mt-1 font-mono-num font-bold">Verification Code: {issuedCodePreview}</p>
              )}
            </div>
          )}

          {subMode === 'login' && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#202D25]">Mobile Number or Email</label>
                <input
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="e.g., 9845012345 or ramesh@farm.in"
                  className="mt-1.5 w-full rounded-lg border border-[#CBD6CA] bg-white px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#202D25]">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="mt-1.5 w-full rounded-lg border border-[#CBD6CA] bg-white px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfoMsg('');
                    setSubMode('forgot');
                  }}
                  className="font-medium text-[#2F855A] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSubMode('register');
                  }}
                  className="font-medium text-[#174D35] hover:underline cursor-pointer"
                >
                  New farmer? Register here
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#174D35] py-3 text-sm font-semibold text-white hover:bg-[#123D2A] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {subMode === 'register' && (
            <form onSubmit={handleRegister} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Ramesh Gowda"
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">Mobile Number or Email</label>
                  <input
                    type="text"
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="e.g., 9845012345"
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">Password (min 6 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a secure password"
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">Preferred Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                  >
                    <option value="en">English</option>
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">State</label>
                  <select
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">District</label>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g., Kolar"
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">Village / Town</label>
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder="e.g., Malur"
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">PIN Code</label>
                  <input
                    type="text"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    placeholder="e.g., 563130"
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm font-mono-num focus:border-[#174D35] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">Farm Size (Acres, optional)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={farmSize}
                    onChange={(e) => setFarmSize(e.target.value)}
                    placeholder="e.g., 4.5"
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm font-mono-num focus:border-[#174D35] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#202D25]">Primary Crops</label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {COMMON_CROPS.map((crop) => {
                    const active = selectedCrops.includes(crop);
                    return (
                      <button
                        key={crop}
                        type="button"
                        onClick={() => toggleCrop(crop)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#174D35] bg-[#174D35] text-white'
                            : 'border-[#CBD6CA] bg-[#F7F9F4] text-[#202D25] hover:bg-[#E8EFE6]'
                        }`}
                      >
                        {crop}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#174D35] py-3 text-sm font-semibold text-white hover:bg-[#123D2A] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? 'Creating Account...' : 'Create Farmer Account'}
              </button>

              <p className="text-center text-xs text-[#718076]">
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSubMode('login');
                  }}
                  className="font-semibold text-[#174D35] hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </p>
            </form>
          )}

          {subMode === 'forgot' && (
            <div className="mt-6 space-y-5">
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#202D25]">Registered Mobile or Email</label>
                  <input
                    type="text"
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="Enter your account contact"
                    className="mt-1.5 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm focus:border-[#174D35] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#174D35] px-4 py-2.5 text-sm font-semibold text-[#174D35] hover:bg-[#EFF4ED] cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Request Verification Code</span>
                </button>
              </form>

              {issuedCodePreview && (
                <form onSubmit={handleConfirmReset} className="space-y-4 border-t border-[#E2E8E1] pt-5">
                  <div>
                    <label className="block text-sm font-medium text-[#202D25]">Verification Code</label>
                    <input
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="Enter 6-digit code"
                      className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#202D25]">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-[#174D35] py-2.5 text-sm font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
                  >
                    Update Password
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => setSubMode('login')}
                className="text-xs font-medium text-[#2F855A] hover:underline cursor-pointer"
              >
                Return to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
