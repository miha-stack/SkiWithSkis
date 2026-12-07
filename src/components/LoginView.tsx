import React, { useMemo, useState } from 'react';
import { ArrowRight, KeyRound, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { Instructor, UserRole } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import { PWAInstallButton } from './PWAInstallButton';

const DEMO_PIN = '1234';

export const LoginView: React.FC = () => {
  const { state, settings, loginAs } = useSkiSchool();
  const [selectedRole, setSelectedRole] = useState<UserRole>('instructor');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [pin, setPin] = useState<string>(DEMO_PIN);
  const [error, setError] = useState<string | null>(null);

  const instructorAccounts = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  const managerAccounts = useMemo(() => {
    const explicitManagers = state.instructors.filter(
      (i) => i.Role === 'Manager' || i.Role === 'Lead Instructor'
    );
    return explicitManagers.length > 0 ? explicitManagers : state.instructors;
  }, [state.instructors]);

  const visibleAccounts: Instructor[] =
    selectedRole === 'instructor' ? instructorAccounts : managerAccounts;

  const effectiveSelectedId =
    visibleAccounts.some((acc) => acc.InstructorID === selectedUserId)
      ? selectedUserId
      : visibleAccounts[0]?.InstructorID || '';

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    setError(null);
    const list = role === 'instructor' ? instructorAccounts : managerAccounts;
    setSelectedUserId(list[0]?.InstructorID || '');
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const account = visibleAccounts.find((a) => a.InstructorID === effectiveSelectedId);
    if (!account) {
      setError('Select an account to continue.');
      return;
    }
    if (pin.trim().length < 4) {
      setError('Enter your 4-digit PIN (Demo PIN: 1234).');
      return;
    }
    if (settings.mode === 'demo' && pin.trim() !== DEMO_PIN) {
      setError('Invalid demo PIN. Use 1234 for Demo Mode.');
      return;
    }
    setError(null);
    loginAs(selectedRole, account);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean Top Bar */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <span className="text-xl font-extrabold font-display tracking-tight text-slate-950 whitespace-nowrap">
            Ski With Skis
          </span>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-medium text-slate-500">
              {settings.mode === 'demo' ? 'Ski With Ease Demo Mode' : 'Google Sheets Connected'}
            </span>
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      {/* Main Split Sign-In Layout */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Context Column */}
          <section className="lg:col-span-5 rounded-2xl bg-slate-950 text-white p-7 sm:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-sky-300">
                Alpine Ski School Operations · Offline-Ready PWA
              </p>
              <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                Sign in to your mountain workspace
              </h1>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                Choose your operational role below. Sessions stay cached offline on your device so schedules remain accessible on chairlifts and mountain peaks.
              </p>

              <div className="mt-8 space-y-5 pt-6 border-t border-slate-800">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <UserCheck className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Ski Instructor Access</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    Day &amp; Week view of your own assigned clients, meeting points, Call/WhatsApp templates, and offline notes — plus a privacy-safe Team View showing other instructors&apos; locations &amp; hours without client data.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Manager / Dispatch Access</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    Master Dispatch Board with Day, Week, Free Hours Finder, and Filtered List views, strict availability enforcement, 2-click lesson transfers, and full school directory management.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-800 text-xs text-slate-400">
              Demo Mode PIN: <strong className="font-mono text-white">1234</strong> · Pre-loaded with Ski With Ease meeting points &amp; sample bookings.
            </div>
          </section>

          {/* Right Sign-In Form */}
          <section className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 flex flex-col justify-between">
            <form onSubmit={handleSignIn} className="space-y-6">
              <div>
                <h2 className="text-xl font-extrabold text-slate-950">Select Role &amp; Account</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Switch roles anytime from the workspace bar after signing in.
                </p>
              </div>

              {/* Role Segmented Control */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleRoleSwitch('instructor')}
                  className={`min-h-[48px] rounded-lg text-sm font-bold transition flex items-center justify-center gap-2 ${
                    selectedRole === 'instructor'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Ski Instructor</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRoleSwitch('manager')}
                  className={`min-h-[48px] rounded-lg text-sm font-bold transition flex items-center justify-center gap-2 ${
                    selectedRole === 'manager'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Manager</span>
                </button>
              </div>

              {/* Account Selector Cards */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  {selectedRole === 'instructor' ? 'Choose Instructor Profile' : 'Choose Manager Profile'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visibleAccounts.map((acc) => {
                    const isSelected = acc.InstructorID === effectiveSelectedId;
                    return (
                      <button
                        key={acc.InstructorID}
                        type="button"
                        onClick={() => {
                          setSelectedUserId(acc.InstructorID);
                          setError(null);
                        }}
                        className={`min-h-[62px] px-4 py-3 rounded-xl border text-left transition flex items-center gap-3 ${
                          isSelected
                            ? 'border-slate-950 bg-slate-950 text-white'
                            : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-sm shrink-0 ring-1 ring-white/30"
                          style={{ backgroundColor: acc.ColorCode }}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-extrabold truncate">{acc.Name}</span>
                          <span
                            className={`block text-xs truncate ${
                              isSelected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {acc.Role} · {acc.Languages}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4-Digit Quick PIN */}
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="login-pin" className="block text-xs font-bold text-slate-700">
                    Access PIN
                  </label>
                  {settings.mode === 'demo' && (
                    <span className="text-xs text-slate-500 font-mono">Demo PIN: 1234</span>
                  )}
                </div>
                <div className="mt-1.5 relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value);
                      setError(null);
                    }}
                    placeholder="Enter 4-digit PIN"
                    className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest text-slate-950 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                </div>
                {error && <p className="mt-1.5 text-xs font-semibold text-red-600">{error}</p>}
              </div>

              <button
                type="submit"
                className="w-full min-h-[52px] rounded-xl bg-sky-700 hover:bg-sky-800 active:scale-[0.99] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition"
              >
                <span>
                  Sign In as {selectedRole === 'manager' ? 'Manager' : 'Instructor'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
