import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Clock, Send, Trash2, X } from 'lucide-react';
import { useSkiSchool } from '../context/SkiSchoolContext';

interface NoticesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NoticesModal: React.FC<NoticesModalProps> = ({ isOpen, onClose }) => {
  const { state, sendNotice, deleteNotice } = useSkiSchool();
  const [targetInstructorId, setTargetInstructorId] = useState<string>('ALL');
  const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    sendNotice({
      targetInstructorId,
      title,
      message,
      priority,
    });
    setTitle('');
    setMessage('');
    setPriority('Normal');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Send Instructor Notice and View Read Receipts"
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-sky-700" />
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                Instructor Notices &amp; Read Receipts
              </h2>
              <p className="text-xs text-slate-500">
                Send mountain updates and track who has confirmed reading them
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notices modal"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Compose Form */}
          <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Recipient</label>
                <select
                  value={targetInstructorId}
                  onChange={(e) => setTargetInstructorId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
                >
                  <option value="ALL">All Instructors ({teachingInstructors.length})</option>
                  {teachingInstructors.map((inst) => (
                    <option key={inst.InstructorID} value={inst.InstructorID}>
                      {inst.Name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Priority</label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPriority('Normal')}
                    className={`min-h-[34px] rounded-lg text-xs font-bold transition ${
                      priority === 'Normal' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriority('Urgent')}
                    className={`min-h-[34px] rounded-lg text-xs font-bold transition ${
                      priority === 'Urgent' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Urgent
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Subject / Headline</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Pleney lift wind hold — relocate 09:00 lesson"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Message</label>
              <textarea
                required
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Clear operational instruction for the instructor..."
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Notice</span>
              </button>
            </div>
          </form>

          {/* Sent Notices & Read Receipts */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-500">
              Sent Notices &amp; Confirmation Status ({(state.notices || []).length})
            </h3>
            {(state.notices || []).length === 0 ? (
              <p className="text-xs text-slate-500">No notices sent yet.</p>
            ) : (
              (state.notices || []).map((notice) => {
                const recipients =
                  notice.TargetInstructorID === 'ALL'
                    ? teachingInstructors
                    : teachingInstructors.filter((i) => i.InstructorID === notice.TargetInstructorID);
                const seenCount = recipients.filter((r) => Boolean(notice.SeenBy?.[r.InstructorID])).length;

                return (
                  <div
                    key={notice.NoticeID}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <span className="text-sm font-extrabold text-slate-950">{notice.Title}</span>
                          {notice.Priority === 'Urgent' && (
                            <span className="font-bold text-red-700">· Urgent</span>
                          )}
                          <span className="font-mono tabular-nums text-slate-500">
                            · Seen {seenCount}/{recipients.length}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-700 leading-relaxed">{notice.Message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteNotice(notice.NoticeID)}
                        aria-label="Delete notice"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Per-Instructor Read Receipts */}
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px]">
                      {recipients.map((rec) => {
                        const seenAt = notice.SeenBy?.[rec.InstructorID];
                        return (
                          <span
                            key={rec.InstructorID}
                            className={`inline-flex items-center gap-1 font-semibold ${
                              seenAt ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {seenAt ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>
                              {rec.Name.split(' ')[0]}:{' '}
                              {seenAt
                                ? `Seen ${new Date(seenAt).toLocaleTimeString('en-GB', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}`
                                : 'Unread'}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
