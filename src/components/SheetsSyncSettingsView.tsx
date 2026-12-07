import React, { useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useSkiSchool } from '../context/SkiSchoolContext';
import { GOOGLE_APPS_SCRIPT_CODE } from '../data/appsScriptCode';
import { PWAInstallButton } from './PWAInstallButton';

export const SheetsSyncSettingsView: React.FC = () => {
  const {
    settings,
    queue,
    syncStatusLabel,
    syncError,
    isEffectivelyOnline,
    updateSettings,
    syncNow,
    pullSheets,
    seedSheets,
    resetDemoData,
    showToast,
  } = useSkiSchool();

  const [urlDraft, setUrlDraft] = useState(settings.appsScriptUrl);
  const [weatherUrlDraft, setWeatherUrlDraft] = useState(settings.weatherLiftUrl);
  const [weatherLabelDraft, setWeatherLabelDraft] = useState(settings.weatherLiftLabel);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleSaveEndpoint = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlDraft.trim();
    updateSettings({
      appsScriptUrl: cleaned,
      mode: cleaned ? 'sheets' : 'demo',
    });
    showToast(
      cleaned
        ? 'Google Apps Script endpoint saved. Ready to pull or seed your sheet.'
        : 'Switched back to Demo Mode.',
      'success'
    );
  };

  const handleSaveWeatherLink = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      weatherLiftUrl: weatherUrlDraft.trim(),
      weatherLiftLabel: weatherLabelDraft.trim() || 'Live Lifts & Weather',
    });
    showToast('Header weather & lift status link updated.', 'success');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      showToast('Code.gs copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      showToast('Could not copy automatically — select and copy manually.', 'warning');
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([GOOGLE_APPS_SCRIPT_CODE], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Offline IndexedDB Cache · Background Sync · Google Sheets REST Middleware
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Google Sheets Sync &amp; Setup
          </h1>
        </div>

        <PWAInstallButton />
      </div>

      {/* Top Grid: Connection Status + Offline Simulator & Resort Lift Link */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Connection & Endpoint Config */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">Backend Mode &amp; Sync Queue</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Status: <strong className="text-slate-900">{syncStatusLabel}</strong> ·{' '}
                  <span className="font-mono tabular-nums">{queue.length}</span> queued mutations
                </p>
              </div>

              <div className="inline-flex p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => updateSettings({ mode: 'demo' })}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition ${
                    settings.mode === 'demo'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Demo Mode
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ mode: 'sheets' })}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition ${
                    settings.mode === 'sheets'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Google Sheets
                </button>
              </div>
            </div>

            {syncError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                {syncError}
              </div>
            )}

            <form onSubmit={handleSaveEndpoint} className="space-y-3">
              <label htmlFor="apps-script-url" className="block text-xs font-bold text-slate-700">
                Google Apps Script Web App URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="apps-script-url"
                  type="url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[46px] px-5 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 whitespace-nowrap"
                >
                  Save URL
                </button>
              </div>
            </form>

            {/* Sync Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={syncNow}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 inline-flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Sync Pending ({queue.length})</span>
              </button>
              <button
                type="button"
                onClick={pullSheets}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 inline-flex items-center justify-center gap-1.5"
              >
                <Database className="w-4 h-4" />
                <span>Pull from Sheets</span>
              </button>
              <button
                type="button"
                onClick={seedSheets}
                className="min-h-[44px] px-3.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-900 inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                <span>Seed Empty Sheet</span>
              </button>
            </div>
          </section>

          {/* Mountain Offline Simulator + Demo Reset */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Mountain Signal Simulator (Test Offline Mode)
                </h2>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Simulate losing 4G/5G on the chairlift. Edit session notes or create bookings while offline, then reconnect to watch queued changes sync automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateSettings({ simulateOffline: !settings.simulateOffline })}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                  settings.simulateOffline
                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                    : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                }`}
              >
                {settings.simulateOffline ? (
                  <>
                    <CloudOff className="w-4 h-4" />
                    <span>Offline Simulated</span>
                  </>
                ) : (
                  <>
                    <Cloud className="w-4 h-4" />
                    <span>{isEffectivelyOnline ? 'Go Offline' : 'Browser Offline'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Pre-populated Ski With Ease locations, instructors, and sample bookings.
              </p>
              <button
                type="button"
                onClick={resetDemoData}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo Data</span>
              </button>
            </div>
          </section>
        </div>

        {/* Right: Configurable Weather & Lift Status Header Link */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-extrabold text-slate-950">
              Header Weather &amp; Lift Status Link
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Configure the live ski area lift status or avalanche report linked directly in the top bar for all instructors.
            </p>
            <form onSubmit={handleSaveWeatherLink} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Button Label</label>
                <input
                  value={weatherLabelDraft}
                  onChange={(e) => setWeatherLabelDraft(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Live Lift / Avalanche URL</label>
                <input
                  type="url"
                  required
                  value={weatherUrlDraft}
                  onChange={(e) => setWeatherUrlDraft(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <a
                  href={settings.weatherLiftUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900"
                >
                  <span>Preview Link</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-slate-800"
                >
                  Update Link
                </button>
              </div>
            </form>
          </section>

          {/* 5-Tab Schema Summary */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-extrabold text-slate-950">Google Sheet Tab Structure</h2>
            <p className="text-xs text-slate-600">
              <code className="font-mono text-slate-900">Code.gs</code> automatically creates these 5 tabs with frozen headers on first request:
            </p>
            <ul className="space-y-2 text-xs text-slate-700">
              <li>
                <strong className="font-mono text-slate-950">Lessons_Schedule</strong> — LessonID, Date, StartTime, EndTime, InstructorID, ClientID, LocationID, Status, LessonType, Notes
              </li>
              <li>
                <strong className="font-mono text-slate-950">Instructors</strong> — InstructorID, Name, Phone, Email, Role, Languages, Certifications, ColorCode
              </li>
              <li>
                <strong className="font-mono text-slate-950">Clients</strong> — ClientID, Name, Phone, WhatsApp, Email, SkillLevel, AgeGroup, EquipmentNotes, GeneralNotes
              </li>
              <li>
                <strong className="font-mono text-slate-950">Locations</strong> — LocationID, Name, ResortArea, PinColor, GPS_Coordinates, Description
              </li>
              <li>
                <strong className="font-mono text-slate-950">Availability</strong> — AvailID, InstructorID, Date, StartTime, EndTime, IsAvailable
              </li>
            </ul>
          </section>
        </div>
      </div>

      {/* Step-by-Step Deployment Guide & Copyable Code.gs */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">
              Google Apps Script Backend (Code.gs)
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              1. Create a Google Sheet → 2. Open <strong>Extensions → Apps Script</strong> → 3. Paste code below → 4. <strong>Deploy → New deployment → Web app</strong> (Execute as: Me, Access: Anyone) → 5. Paste URL above &amp; click <strong>Seed Empty Sheet</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              className="min-h-[42px] px-4 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Copied' : 'Copy Code.gs'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCode}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Download</span>
            </button>
          </div>
        </div>

        <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-[420px] leading-relaxed">
          <code>{GOOGLE_APPS_SCRIPT_CODE}</code>
        </pre>
      </section>
    </div>
  );
};
