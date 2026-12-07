import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AgeGroup,
  Client,
  Instructor,
  MeetingLocation,
  SKILL_LEVELS,
  SkillLevelNumber,
} from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  addDays,
  formatDateISO,
  formatReadableDate,
  getDateStrip,
  getLessonDurationHours,
  getMergedOpenWindows,
  minutesToTime,
} from '../utils/scheduling';
import { AvailabilityModal } from './AvailabilityModal';
import { BookingModal } from './BookingModal';
import { FamilySaleModal } from './FamilySaleModal';
import { DrillDownTarget, ManagerDrillDownDrawer } from './ManagerDrillDownDrawer';

type DirectoryTab = 'clients' | 'instructors' | 'locations' | 'availability';

const COLOR_SWATCHES = [
  '#0284C7', // Alpine Cobalt
  '#DC2626', // Gondola Red
  '#059669', // Pine Emerald
  '#D97706', // Summit Amber
  '#7C3AED', // Glacier Violet
  '#0F766E', // Valley Teal
  '#BE123C', // Alpenglow Crimson
  '#1D4ED8', // Deep Ice Blue
];

export const DirectoryCrudView: React.FC = () => {
  const {
    state,
    upsertClient,
    deleteClient,
    upsertInstructor,
    deleteInstructor,
    upsertLocation,
    deleteLocation,
    replaceInstructorRangeAvailability,
    showToast,
  } = useSkiSchool();

  const [activeTab, setActiveTab] = useState<DirectoryTab>('clients');
  const [search, setSearch] = useState('');
  const [clientLevelFilter, setClientLevelFilter] = useState<'all' | SkillLevelNumber>('all');
  const [clientAgeFilter, setClientAgeFilter] = useState<'all' | AgeGroup>('all');

  // CRUD & Action Modal States
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientModalOpen, setClientModalOpen] = useState(false);

  const [editingInstructor, setEditingInstructor] = useState<Instructor | null>(null);
  const [instructorModalOpen, setInstructorModalOpen] = useState(false);
  const [autoOpen14Days, setAutoOpen14Days] = useState(true);

  const [editingLocation, setEditingLocation] = useState<MeetingLocation | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const [availTarget, setAvailTarget] = useState<{
    instructor: Instructor | null;
    date: string;
    bulk?: boolean;
  } | null>(null);
  const [drillTarget, setDrillTarget] = useState<DrillDownTarget | null>(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingPrefill, setBookingPrefill] = useState<{
    instructorId?: string;
    clientId?: string;
    locationId?: string;
    date?: string;
  }>({});
  const [familyModalOpen, setFamilyModalOpen] = useState(false);

  const todayIso = useMemo(() => formatDateISO(new Date()), []);
  const [rosterStartDate, setRosterStartDate] = useState<string>(todayIso);
  const weekDays = useMemo(() => getDateStrip(rosterStartDate, 7), [rosterStartDate]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.clients.filter((c) => {
      if (clientLevelFilter !== 'all' && c.SkillLevel !== clientLevelFilter) return false;
      if (clientAgeFilter !== 'all' && c.AgeGroup !== clientAgeFilter) return false;
      if (!q) return true;
      return (
        c.Name.toLowerCase().includes(q) ||
        c.Phone.toLowerCase().includes(q) ||
        c.Email.toLowerCase().includes(q) ||
        c.GeneralNotes.toLowerCase().includes(q) ||
        c.EquipmentNotes.toLowerCase().includes(q)
      );
    });
  }, [clientAgeFilter, clientLevelFilter, search, state.clients]);

  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  const openQuickBooking = (prefill: {
    instructorId?: string;
    clientId?: string;
    locationId?: string;
    date?: string;
  }) => {
    setBookingPrefill({ date: todayIso, ...prefill });
    setBookingModalOpen(true);
  };

  // --- Client Form State ---
  const [cForm, setCForm] = useState<Client>({
    ClientID: '',
    Name: '',
    Phone: '',
    WhatsApp: '',
    Email: '',
    SkillLevel: 2,
    AgeGroup: 'Adult',
    EquipmentNotes: '',
    GeneralNotes: '',
  });

  const openClientModal = (client?: Client) => {
    if (client) {
      setEditingClient(client);
      setCForm({ ...client });
    } else {
      setEditingClient(null);
      setCForm({
        ClientID: '',
        Name: '',
        Phone: '',
        WhatsApp: '',
        Email: '',
        SkillLevel: 2,
        AgeGroup: 'Adult',
        EquipmentNotes: '',
        GeneralNotes: '',
      });
    }
    setClientModalOpen(true);
  };

  const saveClientForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cForm.Name.trim()) return;
    upsertClient({
      ...cForm,
      WhatsApp: cForm.WhatsApp.trim() || cForm.Phone.trim(),
    });
    showToast(editingClient ? `Updated ${cForm.Name}.` : `Added client ${cForm.Name}.`, 'success');
    setClientModalOpen(false);
  };

  // --- Instructor Form State ---
  const [iForm, setIForm] = useState<Instructor>({
    InstructorID: '',
    Name: '',
    Phone: '',
    Email: '',
    Role: 'Instructor',
    Languages: 'English, French',
    Certifications: '',
    ColorCode: '#0284C7',
    HourlyRateEUR: 55,
  });

  const openInstructorModal = (inst?: Instructor) => {
    if (inst) {
      setEditingInstructor(inst);
      setIForm({ ...inst, HourlyRateEUR: inst.HourlyRateEUR ?? 55 });
      setAutoOpen14Days(false);
    } else {
      setEditingInstructor(null);
      setIForm({
        InstructorID: '',
        Name: '',
        Phone: '',
        Email: '',
        Role: 'Instructor',
        Languages: 'English, Slovenian, German',
        Certifications: '',
        ColorCode: COLOR_SWATCHES[state.instructors.length % COLOR_SWATCHES.length],
        HourlyRateEUR: 55,
      });
      setAutoOpen14Days(true);
    }
    setInstructorModalOpen(true);
  };

  const saveInstructorForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!iForm.Name.trim()) return;
    const finalId = iForm.InstructorID || `INST-${Date.now().toString(36).toUpperCase()}`;
    upsertInstructor({ ...iForm, InstructorID: finalId });

    if (!editingInstructor && autoOpen14Days && iForm.Role !== 'Manager') {
      const next14 = Array.from({ length: 14 }, (_, idx) => addDays(todayIso, idx));
      replaceInstructorRangeAvailability(finalId, next14, [
        { StartTime: '09:00', EndTime: '16:30' },
      ]);
      showToast(
        `Added ${iForm.Name} and opened 09:00–16:30 working hours for the next 14 days.`,
        'success'
      );
    } else {
      showToast(editingInstructor ? `Updated ${iForm.Name}.` : `Added instructor ${iForm.Name}.`, 'success');
    }
    setInstructorModalOpen(false);
  };

  // --- Location Form State ---
  const [lForm, setLForm] = useState<MeetingLocation>({
    LocationID: '',
    Name: '',
    ResortArea: 'Morzine',
    PinColor: '#0284C7',
    GPS_Coordinates: '',
    Description: '',
  });

  const openLocationModal = (loc?: MeetingLocation) => {
    if (loc) {
      setEditingLocation(loc);
      setLForm({ ...loc });
    } else {
      setEditingLocation(null);
      setLForm({
        LocationID: '',
        Name: '',
        ResortArea: 'Morzine',
        PinColor: COLOR_SWATCHES[state.locations.length % COLOR_SWATCHES.length],
        GPS_Coordinates: '',
        Description: '',
      });
    }
    setLocationModalOpen(true);
  };

  const saveLocationForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lForm.Name.trim()) return;
    upsertLocation(lForm);
    showToast(editingLocation ? `Updated ${lForm.Name}.` : `Added meeting point ${lForm.Name}.`, 'success');
    setLocationModalOpen(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            School Roster, Meeting Points &amp; Working Hours
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Operations Directory
          </h1>
        </div>

        {/* Segmented Sub-Tab Switcher */}
        <div className="inline-flex items-center p-1 bg-slate-200/80 rounded-xl overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'clients', label: `Clients (${state.clients.length})` },
              { id: 'instructors', label: `Team (${state.instructors.length})` },
              { id: 'locations', label: `Locations (${state.locations.length})` },
              { id: 'availability', label: 'Working Hours (Advance)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* CLIENTS TAB */}
      {activeTab === 'clients' && (
        <section className="space-y-4">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[210px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search client, phone, gear or notes..."
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter clients by skill level"
                value={clientLevelFilter}
                onChange={(e) =>
                  setClientLevelFilter(
                    e.target.value === 'all' ? 'all' : (Number(e.target.value) as SkillLevelNumber)
                  )
                }
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
              >
                <option value="all">All Skill Levels</option>
                {([1, 2, 3, 4, 5] as SkillLevelNumber[]).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {SKILL_LEVELS[lvl].shortLabel}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter clients by age group"
                value={clientAgeFilter}
                onChange={(e) => setClientAgeFilter(e.target.value as 'all' | AgeGroup)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
              >
                <option value="all">All Ages</option>
                <option value="Child">Child</option>
                <option value="Teen">Teen</option>
                <option value="Adult">Adult</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFamilyModalOpen(true)}
                className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 text-sky-950 text-xs font-extrabold hover:bg-sky-100 whitespace-nowrap"
              >
                <Users className="w-4 h-4 text-sky-700" />
                <span>Family / Sell Hours</span>
              </button>
              <button
                type="button"
                onClick={() => openClientModal()}
                className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Client</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-200">
            {filteredClients.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No matching clients found.
              </div>
            ) : (
              filteredClients.map((client) => {
                const clientLessons = state.lessons.filter(
                  (l) => l.ClientID === client.ClientID && l.Status !== 'Cancelled'
                );
                const totalHours = clientLessons.reduce(
                  (s, l) => s + getLessonDurationHours(l.StartTime, l.EndTime),
                  0
                );
                const upcomingCount = clientLessons.filter((l) => l.Date >= todayIso).length;

                return (
                  <div
                    key={client.ClientID}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                  >
                    <button
                      type="button"
                      onClick={() => setDrillTarget({ type: 'client', id: client.ClientID })}
                      className="min-w-0 space-y-1 text-left flex-1 group"
                    >
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <h3 className="text-base font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline">
                          {client.Name}
                        </h3>
                        <span className="text-xs font-semibold text-sky-800">
                          {SKILL_LEVELS[client.SkillLevel]?.shortLabel}
                        </span>
                        <span className="text-xs text-slate-500">· {client.AgeGroup}</span>
                        <span className="text-xs font-mono tabular-nums font-bold text-slate-700">
                          · {totalHours.toFixed(1)}h ({upcomingCount} upcoming)
                        </span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-600">
                        {client.Phone} {client.Email ? `· ${client.Email}` : ''}
                      </div>
                      {client.EquipmentNotes && (
                        <p className="text-xs text-slate-600">
                          <strong className="text-slate-800">Gear:</strong> {client.EquipmentNotes}
                        </p>
                      )}
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openQuickBooking({ clientId: client.ClientID })}
                        className="min-h-[40px] px-3 inline-flex items-center gap-1 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-slate-800"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Book</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openClientModal(client)}
                        className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteClient(client.ClientID);
                          showToast(`Removed ${client.Name}.`, 'neutral');
                        }}
                        aria-label={`Delete ${client.Name}`}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* INSTRUCTORS / TEAM TAB */}
      {activeTab === 'instructors' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Click any team member to drill down into their schedule, hourly rate, and advance working hours.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setAvailTarget({
                    instructor: teachingInstructors[0] || null,
                    date: todayIso,
                    bulk: true,
                  })
                }
                className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 text-xs font-extrabold hover:bg-emerald-100 whitespace-nowrap"
              >
                <CalendarClock className="w-4 h-4 text-emerald-700" />
                <span>Set Open Hours (Advance)</span>
              </button>
              <button
                type="button"
                onClick={() => openInstructorModal()}
                className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Instructor</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.instructors.map((inst) => {
              const next7Dates = getDateStrip(todayIso, 7).map((d) => d.iso);
              const open7dHours = next7Dates.reduce((sum, d) => {
                const wins = getMergedOpenWindows(state.availability, inst.InstructorID, d);
                return sum + wins.reduce((ws, w) => ws + (w.end - w.start) / 60, 0);
              }, 0);
              const booked7dHours = state.lessons
                .filter(
                  (l) =>
                    l.InstructorID === inst.InstructorID &&
                    next7Dates.includes(l.Date) &&
                    l.Status !== 'Cancelled'
                )
                .reduce((s, l) => s + getLessonDurationHours(l.StartTime, l.EndTime), 0);

              return (
                <div
                  key={inst.InstructorID}
                  className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setDrillTarget({ type: 'instructor', id: inst.InstructorID })}
                        className="flex items-center gap-2.5 text-left group min-w-0"
                      >
                        <span
                          className="w-4 h-4 rounded-sm shrink-0"
                          style={{ backgroundColor: inst.ColorCode }}
                        />
                        <div className="min-w-0">
                          <h3 className="text-base font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline truncate">
                            {inst.Name}
                          </h3>
                          <p className="text-xs font-semibold text-slate-500">
                            {inst.Role} ·{' '}
                            <span className="font-mono tabular-nums text-slate-800">
                              €{inst.HourlyRateEUR ?? 55}/h
                            </span>
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openInstructorModal(inst)}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteInstructor(inst.InstructorID);
                            showToast(`Removed ${inst.Name}.`, 'neutral');
                          }}
                          aria-label={`Delete ${inst.Name}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <div>
                        <strong className="text-slate-800">Languages:</strong> {inst.Languages}
                      </div>
                      <div>
                        <strong className="text-slate-800">Certifications:</strong>{' '}
                        {inst.Certifications || '—'}
                      </div>
                      <div className="font-mono tabular-nums pt-1">
                        {inst.Phone} {inst.Email ? `· ${inst.Email}` : ''}
                      </div>
                    </div>
                  </div>

                  {inst.Role !== 'Manager' && (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-mono tabular-nums text-slate-600">
                        Next 7d:{' '}
                        <strong className="text-emerald-700">{open7dHours.toFixed(1)}h open</strong> ·{' '}
                        <strong className="text-slate-900">{booked7dHours.toFixed(1)}h booked</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAvailTarget({ instructor: inst, date: todayIso, bulk: true })
                        }
                        className="min-h-[36px] px-3 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Open Hours</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* MEETING POINTS / LOCATIONS TAB */}
      {activeTab === 'locations' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Each meeting point color automatically styles instructor cards and dispatch blocks. Click any location to drill down.
            </p>
            <button
              type="button"
              onClick={() => openLocationModal()}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Location</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {state.locations.map((loc) => {
              const upcomingCount = state.lessons.filter(
                (l) =>
                  l.LocationID === loc.LocationID &&
                  l.Status !== 'Cancelled' &&
                  l.Date >= todayIso
              ).length;
              return (
                <div
                  key={loc.LocationID}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div
                      style={{ backgroundColor: loc.PinColor }}
                      className="h-3 w-full"
                      aria-hidden="true"
                    />
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDrillTarget({ type: 'location', id: loc.LocationID })}
                          className="text-left group min-w-0"
                        >
                          <h3 className="text-base font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline">
                            {loc.Name}
                          </h3>
                          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5" />
                            <span>{loc.ResortArea}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums text-slate-700">
                              {upcomingCount} upcoming
                            </span>
                          </p>
                        </button>
                        <span className="font-mono text-[11px] text-slate-500">{loc.PinColor}</span>
                      </div>

                      <p className="mt-3 text-xs text-slate-700 leading-relaxed">{loc.Description}</p>
                      {loc.GPS_Coordinates && (
                        <p className="mt-2 text-[11px] font-mono tabular-nums text-slate-500">
                          GPS: {loc.GPS_Coordinates}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openQuickBooking({ locationId: loc.LocationID })}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-950 text-white text-xs font-bold hover:bg-slate-800"
                    >
                      Book Here
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openLocationModal(loc)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteLocation(loc.LocationID);
                          showToast(`Removed ${loc.Name}.`, 'neutral');
                        }}
                        aria-label={`Delete ${loc.Name}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ADVANCE WORKING HOURS MATRIX TAB (Week-by-Week Navigation + Bulk Range) */}
      {activeTab === 'availability' && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CalendarClock className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-extrabold text-emerald-950">
                  Advance Working Hours · Week of {formatReadableDate(rosterStartDate)}
                </h2>
                <p className="text-xs text-emerald-900/80">
                  Step forward into future weeks or click <strong>Bulk Open Range</strong> to open an instructor for 7, 14, 30, or 60 days ahead.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setRosterStartDate((d) => addDays(d, -7))}
                  aria-label="Previous week"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-700 hover:bg-slate-100"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRosterStartDate(todayIso)}
                  className="min-h-[40px] px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 border-x border-slate-200"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setRosterStartDate((d) => addDays(d, 7))}
                  aria-label="Next week"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-700 hover:bg-slate-100"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <input
                type="date"
                value={rosterStartDate}
                onChange={(e) => e.target.value && setRosterStartDate(e.target.value)}
                aria-label="Jump roster start date"
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums font-bold text-slate-900"
              />

              <button
                type="button"
                onClick={() =>
                  setAvailTarget({
                    instructor: teachingInstructors[0] || null,
                    date: rosterStartDate,
                    bulk: true,
                  })
                }
                className="min-h-[40px] px-3.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <CalendarClock className="w-4 h-4" />
                <span>Bulk Open Range</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-4 w-56">Instructor</th>
                  {weekDays.map((d) => (
                    <th key={d.iso} className="py-3.5 px-3 text-center font-mono tabular-nums">
                      <div>{d.isToday ? 'Today' : d.dayShort}</div>
                      <div className="text-slate-900">
                        {d.dayNum} {d.monthShort}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {teachingInstructors.map((inst) => (
                  <tr key={inst.InstructorID}>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => setDrillTarget({ type: 'instructor', id: inst.InstructorID })}
                        className="flex items-center gap-2 font-bold text-sm text-slate-950 hover:text-sky-700 hover:underline text-left"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: inst.ColorCode }}
                        />
                        <span>{inst.Name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAvailTarget({ instructor: inst, date: rosterStartDate, bulk: true })
                        }
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                      >
                        <CalendarClock className="w-3 h-3" />
                        <span>Bulk Open Range →</span>
                      </button>
                    </td>
                    {weekDays.map((d) => {
                      const windows = getMergedOpenWindows(
                        state.availability,
                        inst.InstructorID,
                        d.iso
                      );
                      return (
                        <td key={d.iso} className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setAvailTarget({ instructor: inst, date: d.iso, bulk: false })
                            }
                            className={`w-full min-h-[54px] px-2 py-1.5 rounded-xl border text-[11px] font-mono tabular-nums font-semibold transition ${
                              windows.length === 0
                                ? 'bg-unavailable-hatch border-slate-200 text-slate-500 hover:border-slate-400'
                                : 'bg-emerald-50/70 border-emerald-200 text-emerald-950 hover:border-sky-500'
                            }`}
                          >
                            {windows.length === 0 ? (
                              <span>Day Off</span>
                            ) : (
                              windows.map((w, idx) => (
                                <div key={idx}>
                                  {minutesToTime(w.start)}–{minutesToTime(w.end)}
                                </div>
                              ))
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* CLIENT CRUD MODAL */}
      {clientModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
          onClick={() => setClientModalOpen(false)}
        >
          <form
            onSubmit={saveClientForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-sky-700" />
                <h2 className="text-base font-extrabold text-slate-950">
                  {editingClient ? 'Edit Client Profile' : 'New Client'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setClientModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name / Family</label>
                <input
                  required
                  value={cForm.Name}
                  onChange={(e) => setCForm({ ...cForm, Name: e.target.value })}
                  placeholder="e.g., Emma & Jack Wilson"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Age Group</label>
                  <select
                    value={cForm.AgeGroup}
                    onChange={(e) => setCForm({ ...cForm, AgeGroup: e.target.value as AgeGroup })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
                  >
                    <option value="Child">Child</option>
                    <option value="Teen">Teen</option>
                    <option value="Adult">Adult</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Skill Level</label>
                  <select
                    value={cForm.SkillLevel}
                    onChange={(e) =>
                      setCForm({ ...cForm, SkillLevel: Number(e.target.value) as SkillLevelNumber })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
                  >
                    {([1, 2, 3, 4, 5] as SkillLevelNumber[]).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {SKILL_LEVELS[lvl].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
                  <input
                    required
                    value={cForm.Phone}
                    onChange={(e) => setCForm({ ...cForm, Phone: e.target.value })}
                    placeholder="+44 7700 900123"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">WhatsApp</label>
                  <input
                    value={cForm.WhatsApp}
                    onChange={(e) => setCForm({ ...cForm, WhatsApp: e.target.value })}
                    placeholder="Same as phone if blank"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={cForm.Email}
                  onChange={(e) => setCForm({ ...cForm, Email: e.target.value })}
                  placeholder="client@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Equipment &amp; Rental Notes</label>
                <input
                  value={cForm.EquipmentNotes}
                  onChange={(e) => setCForm({ ...cForm, EquipmentNotes: e.target.value })}
                  placeholder="e.g., Renting boots, needs chairlift assistance"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Medical, Language &amp; Progression Notes</label>
                <textarea
                  rows={3}
                  value={cForm.GeneralNotes}
                  onChange={(e) => setCForm({ ...cForm, GeneralNotes: e.target.value })}
                  placeholder="Speaks English/German, goals, allergies or injuries..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClientModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800"
              >
                Save Client
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INSTRUCTOR CRUD MODAL */}
      {instructorModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
          onClick={() => setInstructorModalOpen(false)}
        >
          <form
            onSubmit={saveInstructorForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-950">
                {editingInstructor ? 'Edit Instructor' : 'New Instructor'}
              </h2>
              <button
                type="button"
                onClick={() => setInstructorModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                  <input
                    required
                    value={iForm.Name}
                    onChange={(e) => setIForm({ ...iForm, Name: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Role</label>
                  <select
                    value={iForm.Role}
                    onChange={(e) =>
                      setIForm({ ...iForm, Role: e.target.value as Instructor['Role'] })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
                  >
                    <option value="Instructor">Instructor</option>
                    <option value="Lead Instructor">Lead Instructor</option>
                    <option value="Manager">Manager</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
                  <input
                    value={iForm.Phone}
                    onChange={(e) => setIForm({ ...iForm, Phone: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={iForm.Email}
                    onChange={(e) => setIForm({ ...iForm, Email: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Languages</label>
                  <input
                    value={iForm.Languages}
                    onChange={(e) => setIForm({ ...iForm, Languages: e.target.value })}
                    placeholder="English, Slovenian, German"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Hourly Rate (€/h)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={iForm.HourlyRateEUR ?? 55}
                    onChange={(e) =>
                      setIForm({ ...iForm, HourlyRateEUR: Number(e.target.value) || 0 })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Certifications &amp; Specialties</label>
                <input
                  value={iForm.Certifications}
                  onChange={(e) => setIForm({ ...iForm, Certifications: e.target.value })}
                  placeholder="BASI ISTD, Off-Piste, Nervous Skiers"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Roster Accent Color</label>
                <div className="flex items-center gap-2 flex-wrap">
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setIForm({ ...iForm, ColorCode: hex })}
                      style={{ backgroundColor: hex }}
                      className={`w-8 h-8 rounded-lg transition ${
                        iForm.ColorCode === hex ? 'ring-2 ring-offset-2 ring-slate-950' : ''
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={iForm.ColorCode}
                    onChange={(e) => setIForm({ ...iForm, ColorCode: e.target.value })}
                    className="w-9 h-8 rounded cursor-pointer border border-slate-300"
                  />
                </div>
              </div>
              {!editingInstructor && iForm.Role !== 'Manager' && (
                <label className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoOpen14Days}
                    onChange={(e) => setAutoOpen14Days(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-700"
                  />
                  <span className="text-xs font-semibold text-emerald-950">
                    Auto-open working hours (09:00–16:30) for the next 14 days so they are immediately bookable
                  </span>
                </label>
              )}
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInstructorModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800"
              >
                Save Instructor
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LOCATION CRUD MODAL */}
      {locationModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
          onClick={() => setLocationModalOpen(false)}
        >
          <form
            onSubmit={saveLocationForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-950">
                {editingLocation ? 'Edit Meeting Point' : 'New Meeting Point'}
              </h2>
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Meeting Point Name</label>
                  <input
                    required
                    value={lForm.Name}
                    onChange={(e) => setLForm({ ...lForm, Name: e.target.value })}
                    placeholder="e.g., Super Morzine Top"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Resort Area</label>
                  <input
                    required
                    value={lForm.ResortArea}
                    onChange={(e) => setLForm({ ...lForm, ResortArea: e.target.value })}
                    placeholder="Morzine / Les Gets / Avoriaz"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Location Pin Color (HEX)
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setLForm({ ...lForm, PinColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`w-8 h-8 rounded-lg transition ${
                        lForm.PinColor.toUpperCase() === hex.toUpperCase()
                          ? 'ring-2 ring-offset-2 ring-slate-950'
                          : ''
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={lForm.PinColor}
                    onChange={(e) => setLForm({ ...lForm, PinColor: e.target.value })}
                    className="w-9 h-8 rounded cursor-pointer border border-slate-300"
                  />
                  <input
                    value={lForm.PinColor}
                    onChange={(e) => setLForm({ ...lForm, PinColor: e.target.value })}
                    className="w-24 min-h-[36px] rounded-lg border border-slate-300 px-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">GPS Coordinates</label>
                <input
                  value={lForm.GPS_Coordinates}
                  onChange={(e) => setLForm({ ...lForm, GPS_Coordinates: e.target.value })}
                  placeholder="46.1731, 6.6974"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Exact Standing Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={lForm.Description}
                  onChange={(e) => setLForm({ ...lForm, Description: e.target.value })}
                  placeholder="e.g., By the yellow ski school flag next to the lift ticket office..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800"
              >
                Save Location
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Advance Working Hours Modal */}
      {availTarget && (
        <AvailabilityModal
          instructor={availTarget.instructor}
          date={availTarget.date}
          initialBulkMode={availTarget.bulk}
          onClose={() => setAvailTarget(null)}
        />
      )}

      {/* Universal Drill-Down Drawer */}
      <ManagerDrillDownDrawer
        target={drillTarget}
        onNavigate={(next) => setDrillTarget(next)}
        onClose={() => setDrillTarget(null)}
        onBookNew={(prefill) => openQuickBooking(prefill)}
        onOpenAvailability={(instructor, date, bulk) =>
          setAvailTarget({ instructor, date, bulk })
        }
        onEditEntity={(t) => {
          setDrillTarget(null);
          if (t.type === 'client') {
            const found = state.clients.find((c) => c.ClientID === t.id);
            if (found) openClientModal(found);
          } else if (t.type === 'instructor') {
            const found = state.instructors.find((i) => i.InstructorID === t.id);
            if (found) openInstructorModal(found);
          } else {
            const found = state.locations.find((l) => l.LocationID === t.id);
            if (found) openLocationModal(found);
          }
        }}
      />

      {/* Quick Booking & Family Sale Modals */}
      <BookingModal
        isOpen={bookingModalOpen}
        prefill={bookingPrefill}
        onClose={() => setBookingModalOpen(false)}
      />

      <FamilySaleModal
        isOpen={familyModalOpen}
        defaultDate={todayIso}
        onClose={() => setFamilyModalOpen(false)}
      />
    </div>
  );
};
