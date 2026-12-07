import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Download,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  addDays,
  formatDateISO,
  formatReadableDate,
  getLessonDurationHours,
  timeToMinutes,
} from '../utils/scheduling';

type BillingStatusFilter = 'billable' | 'completed-only' | 'include-scheduled' | 'approved-only';

export const ManagerPayrollView: React.FC = () => {
  const {
    state,
    upsertInstructor,
    togglePayrollApproval,
    approveLessonsBatch,
    addPayrollAdjustment,
    deletePayrollAdjustment,
    showToast,
  } = useSkiSchool();

  const todayIso = useMemo(() => formatDateISO(new Date()), []);
  const [startDate, setStartDate] = useState<string>(() => addDays(todayIso, -6));
  const [endDate, setEndDate] = useState<string>(() => addDays(todayIso, 6));
  const [instructorFilter, setInstructorFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<BillingStatusFilter>('include-scheduled');

  // Manual Adjustment Form
  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );
  const [adjInstId, setAdjInstId] = useState<string>(() => teachingInstructors[0]?.InstructorID || '');
  const [adjDate, setAdjDate] = useState<string>(todayIso);
  const [adjHours, setAdjHours] = useState<string>('0');
  const [adjBonus, setAdjBonus] = useState<string>('0');
  const [adjReason, setAdjReason] = useState<string>('');

  const applyDatePreset = (preset: 'today' | 'last7' | 'next7' | 'month' | 'all') => {
    if (preset === 'today') {
      setStartDate(todayIso);
      setEndDate(todayIso);
    } else if (preset === 'last7') {
      setStartDate(addDays(todayIso, -6));
      setEndDate(todayIso);
    } else if (preset === 'next7') {
      setStartDate(todayIso);
      setEndDate(addDays(todayIso, 6));
    } else if (preset === 'month') {
      const [y, m] = todayIso.split('-');
      setStartDate(`${y}-${m}-01`);
      setEndDate(`${y}-${m}-31`);
    } else {
      setStartDate('2020-01-01');
      setEndDate('2035-12-31');
    }
  };

  // Filtered Lessons inside date range
  const matchingLessons = useMemo(() => {
    return state.lessons
      .filter((l) => {
        if (l.Status === 'Cancelled' || l.InstructorID === 'UNASSIGNED') return false;
        if (l.Date < startDate || l.Date > endDate) return false;
        if (instructorFilter !== 'all' && l.InstructorID !== instructorFilter) return false;
        if (statusFilter === 'completed-only' && l.Status !== 'Completed') return false;
        if (statusFilter === 'billable' && l.Status !== 'Completed' && l.Status !== 'No-Show') {
          return false;
        }
        if (statusFilter === 'approved-only' && !l.PayrollApproved) return false;
        return true;
      })
      .sort((a, b) => a.Date.localeCompare(b.Date) || timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
  }, [endDate, instructorFilter, startDate, state.lessons, statusFilter]);

  const matchingAdjustments = useMemo(() => {
    return (state.payrollAdjustments || []).filter((a) => {
      if (a.Date < startDate || a.Date > endDate) return false;
      if (instructorFilter !== 'all' && a.InstructorID !== instructorFilter) return false;
      return true;
    });
  }, [endDate, instructorFilter, startDate, state.payrollAdjustments]);

  // Per-Instructor Summary Rows
  const summaryRows = useMemo(() => {
    const visibleInst =
      instructorFilter === 'all'
        ? teachingInstructors
        : teachingInstructors.filter((i) => i.InstructorID === instructorFilter);

    return visibleInst.map((inst) => {
      const instLessons = matchingLessons.filter((l) => l.InstructorID === inst.InstructorID);
      const instAdjs = matchingAdjustments.filter((a) => a.InstructorID === inst.InstructorID);

      let completedHours = 0;
      let noShowHours = 0;
      let scheduledHours = 0;
      let approvedHours = 0;
      let approvedCount = 0;

      instLessons.forEach((l) => {
        const hrs = getLessonDurationHours(l.StartTime, l.EndTime);
        if (l.Status === 'Completed') completedHours += hrs;
        else if (l.Status === 'No-Show') noShowHours += hrs;
        else scheduledHours += hrs;
        if (l.PayrollApproved) {
          approvedHours += hrs;
          approvedCount += 1;
        }
      });

      const adjHours = instAdjs.reduce((s, a) => s + a.HoursDelta, 0);
      const adjBonus = instAdjs.reduce((s, a) => s + a.BonusEUR, 0);
      const totalHours = completedHours + noShowHours + scheduledHours + adjHours;
      const rate = inst.HourlyRateEUR ?? 55;
      const grossEUR = totalHours * rate + adjBonus;

      return {
        instructor: inst,
        lessons: instLessons,
        completedHours,
        noShowHours,
        scheduledHours,
        adjHours,
        adjBonus,
        totalHours,
        approvedHours,
        approvedCount,
        rate,
        grossEUR,
      };
    });
  }, [instructorFilter, matchingAdjustments, matchingLessons, teachingInstructors]);

  const grandTotals = useMemo(() => {
    return summaryRows.reduce(
      (acc, r) => ({
        hours: acc.hours + r.totalHours,
        approvedHours: acc.approvedHours + r.approvedHours,
        pendingHours: acc.pendingHours + Math.max(0, r.totalHours - r.approvedHours),
        grossEUR: acc.grossEUR + r.grossEUR,
      }),
      { hours: 0, approvedHours: 0, pendingHours: 0, grossEUR: 0 }
    );
  }, [summaryRows]);

  const handleRateChange = (instructorId: string, nextRateStr: string) => {
    const inst = state.instructors.find((i) => i.InstructorID === instructorId);
    if (!inst) return;
    const parsed = Math.max(0, Number(nextRateStr) || 0);
    upsertInstructor({ ...inst, HourlyRateEUR: parsed });
  };

  const handleAddAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = adjInstId || teachingInstructors[0]?.InstructorID;
    if (!targetId || !adjReason.trim()) return;
    addPayrollAdjustment({
      InstructorID: targetId,
      Date: adjDate,
      HoursDelta: Number(adjHours) || 0,
      BonusEUR: Number(adjBonus) || 0,
      Reason: adjReason.trim(),
    });
    setAdjHours('0');
    setAdjBonus('0');
    setAdjReason('');
  };

  const downloadCsv = (filename: string, headers: string[], rows: Array<Array<string | number>>) => {
    const escapeCell = (val: string | number) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csvLines = [
      headers.map(escapeCell).join(','),
      ...rows.map((r) => r.map(escapeCell).join(',')),
    ];
    // UTF-8 BOM so Excel opens Slovenian/European characters (č, š, ž, €) cleanly
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${filename}`, 'success');
  };

  const handleExportSummaryCsv = () => {
    downloadCsv(
      `ski-with-skis-payroll-summary-${startDate}-to-${endDate}.csv`,
      [
        'Instructor',
        'Completed Hours',
        'No-Show Hours',
        'Scheduled Hours',
        'Adjustment Hours',
        'Total Hours',
        'Approved Hours',
        'Hourly Rate (EUR)',
        'Bonus / Supplement (EUR)',
        'Gross Total (EUR)',
      ],
      summaryRows.map((r) => [
        r.instructor.Name,
        r.completedHours.toFixed(2),
        r.noShowHours.toFixed(2),
        r.scheduledHours.toFixed(2),
        r.adjHours.toFixed(2),
        r.totalHours.toFixed(2),
        r.approvedHours.toFixed(2),
        r.rate.toFixed(2),
        r.adjBonus.toFixed(2),
        r.grossEUR.toFixed(2),
      ])
    );
  };

  const handleExportDetailedCsv = () => {
    downloadCsv(
      `ski-with-skis-lessons-timesheet-${startDate}-to-${endDate}.csv`,
      [
        'LessonID',
        'Date',
        'StartTime',
        'EndTime',
        'Hours',
        'Instructor',
        'Client',
        'Location',
        'LessonType',
        'Status',
        'PayrollApproved',
        'RateEUR',
        'LineGrossEUR',
      ],
      matchingLessons.map((l) => {
        const inst = state.instructors.find((i) => i.InstructorID === l.InstructorID);
        const client = state.clients.find((c) => c.ClientID === l.ClientID);
        const loc = state.locations.find((locItem) => locItem.LocationID === l.LocationID);
        const hrs = getLessonDurationHours(l.StartTime, l.EndTime);
        const rate = inst?.HourlyRateEUR ?? 55;
        return [
          l.LessonID,
          l.Date,
          l.StartTime,
          l.EndTime,
          hrs.toFixed(2),
          inst?.Name || l.InstructorID,
          client?.Name || l.ClientID,
          loc?.Name || l.LocationID,
          l.LessonType,
          l.Status,
          l.PayrollApproved ? 'YES' : 'NO',
          rate.toFixed(2),
          (hrs * rate).toFixed(2),
        ];
      })
    );
  };

  const unapprovedIds = matchingLessons.filter((l) => !l.PayrollApproved).map((l) => l.LessonID);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Manager Timesheet Verification, Rates, Adjustments &amp; Export
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Hours &amp; Payroll Billing
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportSummaryCsv}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Summary CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportDetailedCsv}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Detailed CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-3.5 rounded-xl bg-slate-950 text-white hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Filter Controls */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'last7', label: 'Last 7 Days' },
              { id: 'next7', label: 'Next 7 Days' },
              { id: 'month', label: 'This Month' },
              { id: 'all', label: 'All Time' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyDatePreset(p.id)}
              className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Instructor</label>
            <select
              value={instructorFilter}
              onChange={(e) => setInstructorFilter(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
            >
              <option value="all">All Instructors</option>
              {teachingInstructors.map((inst) => (
                <option key={inst.InstructorID} value={inst.InstructorID}>
                  {inst.Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Lesson Scope</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as BillingStatusFilter)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
            >
              <option value="include-scheduled">All Active (Completed + Scheduled)</option>
              <option value="billable">Billable Only (Completed + No-Show)</option>
              <option value="completed-only">Completed Only</option>
              <option value="approved-only">Manager Approved Only</option>
            </select>
          </div>
        </div>
      </section>

      {/* Grand Totals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-950 text-white p-4">
          <div className="text-xs text-slate-400">Total Hours</div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums">
            {grandTotals.hours.toFixed(1)}h
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Approved Hours</div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-emerald-700">
            {grandTotals.approvedHours.toFixed(1)}h
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Pending Approval</div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-amber-700">
            {grandTotals.pendingHours.toFixed(1)}h
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Gross Payroll Total</div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-950">
            €{grandTotals.grossEUR.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Per-Instructor Billing Summary Table */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-950">
            Instructor Summary &amp; Hourly Rates (Gross)
          </h2>
          {unapprovedIds.length > 0 && (
            <button
              type="button"
              onClick={() => approveLessonsBatch(unapprovedIds, true)}
              className="min-h-[36px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Approve All ({unapprovedIds.length})</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold">
                <th className="py-3 px-4">Instructor</th>
                <th className="py-3 px-3 text-right">Completed</th>
                <th className="py-3 px-3 text-right">Scheduled</th>
                <th className="py-3 px-3 text-right">Adj.</th>
                <th className="py-3 px-3 text-right">Total Hrs</th>
                <th className="py-3 px-3 text-right">Rate (€/h)</th>
                <th className="py-3 px-3 text-right">Bonus (€)</th>
                <th className="py-3 px-4 text-right">Gross (€)</th>
                <th className="py-3 px-4 text-right">Sign-off</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {summaryRows.map((row) => {
                const pendingIds = row.lessons
                  .filter((l) => !l.PayrollApproved)
                  .map((l) => l.LessonID);
                return (
                  <tr key={row.instructor.InstructorID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-extrabold text-slate-950">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: row.instructor.ColorCode }}
                        />
                        <span>{row.instructor.Name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                      {(row.completedHours + row.noShowHours).toFixed(1)}h
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.scheduledHours.toFixed(1)}h
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.adjHours >= 0 ? `+${row.adjHours.toFixed(1)}h` : `${row.adjHours.toFixed(1)}h`}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-extrabold text-slate-950">
                      {row.totalHours.toFixed(1)}h
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        aria-label={`Hourly rate for ${row.instructor.Name}`}
                        value={row.rate}
                        onChange={(e) => handleRateChange(row.instructor.InstructorID, e.target.value)}
                        className="w-20 min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-right font-mono tabular-nums font-bold text-slate-900"
                      />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      €{row.adjBonus.toFixed(0)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-sm font-extrabold text-slate-950">
                      €{row.grossEUR.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {pendingIds.length === 0 ? (
                        <span className="font-bold text-emerald-700 font-mono tabular-nums">
                          {row.approvedCount}/{row.lessons.length} OK
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => approveLessonsBatch(pendingIds, true)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px]"
                        >
                          Approve ({pendingIds.length})
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Manual Hours / Bonus Adjustments */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-sm font-extrabold text-slate-950">
            Manual Hours &amp; Supplement Adjustments
          </h2>
          <p className="text-xs text-slate-500">
            Log training hours, mountain guiding supplements, or equipment allowances.
          </p>
        </div>

        <form onSubmit={handleAddAdjustment} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
          <select
            value={adjInstId}
            onChange={(e) => setAdjInstId(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
          >
            {teachingInstructors.map((i) => (
              <option key={i.InstructorID} value={i.InstructorID}>
                {i.Name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={adjDate}
            onChange={(e) => setAdjDate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-mono tabular-nums"
          />
          <input
            type="number"
            step="0.5"
            value={adjHours}
            onChange={(e) => setAdjHours(e.target.value)}
            placeholder="± Hours"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-mono tabular-nums"
          />
          <input
            type="number"
            step="5"
            value={adjBonus}
            onChange={(e) => setAdjBonus(e.target.value)}
            placeholder="± EUR Bonus"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-mono tabular-nums"
          />
          <input
            required
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
            placeholder="Reason (e.g. Off-piste bonus)"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </form>

        {matchingAdjustments.length > 0 && (
          <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
            {matchingAdjustments.map((adj) => {
              const inst = state.instructors.find((i) => i.InstructorID === adj.InstructorID);
              return (
                <div
                  key={adj.AdjustmentID}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-slate-950">{inst?.Name}</span>
                    <span className="text-slate-400"> · </span>
                    <span className="font-mono tabular-nums text-slate-600">{adj.Date}</span>
                    <span className="text-slate-400"> · </span>
                    <span className="text-slate-700">{adj.Reason}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                    {adj.HoursDelta !== 0 && (
                      <span className="font-bold text-sky-700">
                        {adj.HoursDelta > 0 ? `+${adj.HoursDelta}h` : `${adj.HoursDelta}h`}
                      </span>
                    )}
                    {adj.BonusEUR !== 0 && (
                      <span className="font-bold text-emerald-700">
                        {adj.BonusEUR > 0 ? `+€${adj.BonusEUR}` : `-€${Math.abs(adj.BonusEUR)}`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => deletePayrollAdjustment(adj.AdjustmentID)}
                      aria-label="Delete adjustment"
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Lesson-by-Lesson Timesheet Audit Table */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-950">
            Detailed Lesson Audit ({matchingLessons.length})
          </h2>
          <span className="text-xs text-slate-500">Click Approve to lock verified hours</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold">
                <th className="py-2.5 px-4">Date &amp; Time</th>
                <th className="py-2.5 px-4">Instructor</th>
                <th className="py-2.5 px-4">Client &amp; Type</th>
                <th className="py-2.5 px-4 text-right">Hours</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Line Gross</th>
                <th className="py-2.5 px-4 text-right">Verify</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matchingLessons.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    No lessons match the selected payroll period and filters.
                  </td>
                </tr>
              ) : (
                matchingLessons.map((lesson) => {
                  const inst = state.instructors.find((i) => i.InstructorID === lesson.InstructorID);
                  const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                  const hrs = getLessonDurationHours(lesson.StartTime, lesson.EndTime);
                  const rate = inst?.HourlyRateEUR ?? 55;
                  return (
                    <tr key={lesson.LessonID} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatReadableDate(lesson.Date)}
                        </div>
                        <div className="font-mono tabular-nums text-slate-500">
                          {lesson.StartTime}–{lesson.EndTime}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-950 whitespace-nowrap">
                        {inst?.Name}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{client?.Name}</div>
                        <div className="text-slate-500">{lesson.LessonType}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-950">
                        {hrs.toFixed(1)}h
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            lesson.Status === 'Completed'
                              ? 'text-emerald-700'
                              : lesson.Status === 'No-Show'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {lesson.Status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-950">
                        €{(hrs * rate).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => togglePayrollApproval(lesson.LessonID)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition ${
                            lesson.PayrollApproved
                              ? 'bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{lesson.PayrollApproved ? 'Approved' : 'Approve'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
