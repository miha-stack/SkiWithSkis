/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock,
  Cloud,
  CloudOff,
  ExternalLink,
  FolderKanban,
  LayoutGrid,
  LogOut,
  MapPin,
  Receipt,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { useSkiSchool } from './context/SkiSchoolContext';
import { LoginView } from './components/LoginView';
import { InstructorAgendaView } from './components/InstructorAgendaView';
import { InstructorHoursView } from './components/InstructorHoursView';
import { InstructorTeamScheduleView } from './components/InstructorTeamScheduleView';
import { ManagerDispatchBoard } from './components/ManagerDispatchBoard';
import { ManagerPayrollView } from './components/ManagerPayrollView';
import { DirectoryCrudView } from './components/DirectoryCrudView';
import { SheetsSyncSettingsView } from './components/SheetsSyncSettingsView';
import { PWAInstallButton } from './components/PWAInstallButton';

type AppTab = 'agenda' | 'hours' | 'team' | 'dispatch' | 'payroll' | 'directory' | 'sync';

interface NavItem {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const INSTRUCTOR_NAV: NavItem[] = [
  { id: 'agenda', label: 'My Calendar', shortLabel: 'Calendar', icon: CalendarDays },
  { id: 'hours', label: 'My Hours', shortLabel: 'Hours', icon: Clock },
  { id: 'team', label: 'Team Locations', shortLabel: 'Team', icon: MapPin },
  { id: 'sync', label: 'Offline & Sync', shortLabel: 'Sync', icon: Settings2 },
];

const MANAGER_NAV: NavItem[] = [
  { id: 'dispatch', label: 'Dispatch', shortLabel: 'Dispatch', icon: LayoutGrid },
  { id: 'payroll', label: 'Billing & Hours', shortLabel: 'Payroll', icon: Receipt },
  { id: 'directory', label: 'Directory', shortLabel: 'Directory', icon: FolderKanban },
  { id: 'agenda', label: 'Instructor View', shortLabel: 'Agenda', icon: CalendarDays },
  { id: 'sync', label: 'Sheets Sync', shortLabel: 'Sync', icon: Settings2 },
];

export default function App() {
  const {
    isHydrated,
    state,
    session,
    logout,
    settings,
    syncStatus,
    syncStatusLabel,
    isEffectivelyOnline,
    toast,
    syncNow,
  } = useSkiSchool();

  const [activeTab, setActiveTab] = useState<AppTab>('agenda');

  // Ensure default landing tab matches signed-in role and prevent unauthorized tabs
  useEffect(() => {
    if (!session) return;
    if (session.role === 'instructor') {
      if (activeTab === 'dispatch' || activeTab === 'directory' || activeTab === 'payroll') {
        setActiveTab('agenda');
      }
    } else if (session.role === 'manager') {
      if (activeTab === 'team' || activeTab === 'hours' || activeTab === 'agenda') {
        setActiveTab('dispatch');
      }
    }
  }, [session]);

  const navItems = useMemo(
    () => (session?.role === 'manager' ? MANAGER_NAV : INSTRUCTOR_NAV),
    [session?.role]
  );

  // Unread Manager Notices count for signed-in instructor (shown on Hours tab)
  const unreadInstructorNotices = useMemo(() => {
    if (!session || session.role !== 'instructor' || !session.userId) return 0;
    return state.notices.filter(
      (n) =>
        (n.TargetInstructorID === 'ALL' || n.TargetInstructorID === session.userId) &&
        !n.SeenBy[session.userId]
    ).length;
  }, [session, state.notices]);

  if (!isHydrated) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="text-lg font-extrabold font-display text-slate-950">Ski With Skis</div>
          <p className="text-xs text-slate-500">Loading offline schedule cache...</p>
        </div>
      </div>
    );
  }

  // Require Role Sign-In (Instructor or Manager)
  if (!session) {
    return <LoginView />;
  }

  // Ultra-compact mobile top chrome when instructor is on the snow calendar so the hourly grid starts above the fold
  const isCompactSnowCalendar = session.role === 'instructor' && activeTab === 'agenda';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Desktop & Mobile Top Bar (Clean 3-Zone Contract: Brand — Nav Links — 1 Primary Action) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div
          className={`max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3 lg:gap-8 ${
            isCompactSnowCalendar ? 'h-11 md:h-16' : 'h-13 sm:h-16'
          }`}
        >
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab(session.role === 'manager' ? 'dispatch' : 'agenda')}
            className="text-base sm:text-xl font-extrabold font-display tracking-tight text-slate-950 whitespace-nowrap shrink-0"
          >
            Ski With Skis
          </button>

          {/* Zone 2: Role-specific single-line text nav links (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-semibold"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              const showBadge = item.id === 'hours' && unreadInstructorNotices > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    active
                      ? 'border-sky-700 text-slate-950'
                      : 'border-transparent text-slate-600 hover:text-slate-950 hover:border-slate-300'
                  }`}
                >
                  <span>{item.label}</span>
                  {showBadge && (
                    <span className="text-[11px] font-mono tabular-nums font-extrabold text-amber-700">
                      ({unreadInstructorNotices})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Header Action (Configurable Weather & Lift Status Link) */}
          <div className="flex items-center shrink-0">
            <a
              href={settings.weatherLiftUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 rounded-lg bg-slate-950 text-white text-xs font-bold hover:bg-slate-800 transition whitespace-nowrap shrink-0 ${
                isCompactSnowCalendar ? 'min-h-[32px] px-2.5 md:min-h-[40px] md:px-3.5 md:rounded-xl' : 'min-h-[38px] px-3 sm:min-h-[40px] sm:px-3.5 sm:rounded-xl'
              }`}
            >
              <span className="max-w-[110px] sm:max-w-[200px] truncate">
                {settings.weatherLiftLabel || 'Lifts & Weather'}
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
        </div>
      </header>

      {/* Workspace Operational Sync & Account Strip (hidden on mobile Instructor Calendar to maximize snow calendar height) */}
      <div
        className={`border-b border-slate-200 bg-slate-100/80 ${
          isCompactSnowCalendar ? 'hidden md:block' : 'block'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={syncNow}
              className={`inline-flex items-center gap-1.5 font-bold whitespace-nowrap transition ${
                syncStatus === 'offline-pending' || syncStatus === 'offline'
                  ? 'text-amber-800 hover:text-amber-950'
                  : syncStatus === 'error'
                  ? 'text-red-700 hover:text-red-900'
                  : 'text-emerald-800 hover:text-emerald-950'
              }`}
              title="Tap to sync pending changes"
            >
              {!isEffectivelyOnline ? (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              ) : syncStatus === 'syncing' ? (
                <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{syncStatusLabel}</span>
            </button>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-700 font-semibold truncate">
              {session.userName} ({session.role === 'manager' ? 'Manager' : 'Instructor'})
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-950 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Account</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Role-Gated Content Area */}
      <main className="flex-1 pb-20 md:pb-10">
        {activeTab === 'agenda' && <InstructorAgendaView />}
        {activeTab === 'hours' && session.role === 'instructor' && <InstructorHoursView />}
        {activeTab === 'team' && session.role === 'instructor' && <InstructorTeamScheduleView />}
        {activeTab === 'dispatch' && session.role === 'manager' && <ManagerDispatchBoard />}
        {activeTab === 'payroll' && session.role === 'manager' && <ManagerPayrollView />}
        {activeTab === 'directory' && session.role === 'manager' && <DirectoryCrudView />}
        {activeTab === 'sync' && <SheetsSyncSettingsView />}
      </main>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-16 md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50 rounded-xl px-4 py-3 text-xs font-bold shadow-lg border ${
            toast.tone === 'error'
              ? 'bg-red-950 text-white border-red-800'
              : toast.tone === 'warning'
              ? 'bg-amber-950 text-amber-50 border-amber-800'
              : toast.tone === 'success'
              ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
              : 'bg-slate-950 text-white border-slate-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div
          className={`grid h-[54px] items-center ${
            navItems.length === 5 ? 'grid-cols-5' : navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const showDot = item.id === 'hours' && unreadInstructorNotices > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition ${
                  active ? 'text-sky-700 font-bold' : 'text-slate-500 font-medium'
                }`}
              >
                <span className="relative">
                  <Icon className="w-5 h-5" />
                  {showDot && (
                    <span
                      className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-amber-600 ring-2 ring-white"
                      aria-label={`${unreadInstructorNotices} unread notices`}
                    />
                  )}
                </span>
                <span className="text-[10px] tracking-tight">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
