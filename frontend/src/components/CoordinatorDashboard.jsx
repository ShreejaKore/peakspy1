import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Printer,
  Users,
  Award,
  PhoneCall,
  XCircle,
  Clock,
  Mic,
  Search,
  RefreshCw,
} from 'lucide-react';
import { trackerApi } from '../api';

export default function CoordinatorDashboard() {
  const [learners, setLearners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [listeningCmd, setListeningCmd] = useState(false);

  const handleVoiceCommand = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setToast('Voice commands require Chrome/Edge SpeechRecognition.');
      return;
    }
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setListeningCmd(true);
    rec.onresult = (e) => {
      const cmd = (e.results[0]?.[0]?.transcript || '').trim();
      setListeningCmd(false);
      if (!cmd) return;
      const low = cmd.toLowerCase();
      if (low.startsWith('search ')) {
        setSearchQuery(cmd.slice(7).trim());
        setToast(`Filtered learners by "${cmd.slice(7).trim()}"`);
      } else {
        setSearchQuery(cmd);
        setToast(`Voice command: "${cmd}"`);
      }
    };
    rec.onerror = () => setListeningCmd(false);
    rec.onend = () => setListeningCmd(false);
    rec.start();
  };

  const filteredLearners = learners.filter((l) =>
    !searchQuery.trim()
      ? true
      : (l.name || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await trackerApi.listLearners();
      setLearners(res.learners || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const handleRollcall = async (profileId, name, status) => {
    await trackerApi.rollcall({ profile_id: profileId, status });
    showToast(`Marked ${name} as ${status} — Streak & DRI recalculated.`);
    await loadData();
  };

  const handleToggleCompetency = async (profileId, milestoneId, current) => {
    await trackerApi.toggleCompetency({
      profile_id: profileId,
      milestone_id: milestoneId,
      is_achieved: !current,
    });
    showToast('Competency milestone updated & DRI recalculated.');
    await loadData();
  };

  const handleLogCounseling = async (profileId, name) => {
    await trackerApi.logCounseling({
      profile_id: profileId,
      notes: `Prerak phone/home follow-up logged for ${name}. Offered flexible evening slot.`,
    });
    showToast(`Counseling follow-up logged for ${name}.`);
    await loadData();
  };

  const highRiskLearners = learners.filter((l) => l.high_priority_alert);
  const avgStreak = learners.length
    ? (
        learners.reduce((acc, l) => acc + (l.streak?.current_streak || 0), 0) /
        learners.length
      ).toFixed(1)
    : '0.0';
  const totalMilestones = learners.reduce(
    (acc, l) => acc + (l.competencies?.filter((c) => c.is_achieved).length || 0),
    0
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Coordinator Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-slate-300 bg-white p-6 shadow-sm">
        <div>
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-extrabold uppercase text-indigo-900">
            Bengaluru Rural / Peri-Urban Batch (BLR_RURAL_B1)
          </span>
          <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
            Volunteer & Coordinator Dashboard
          </h2>
          <p className="text-sm font-medium text-slate-600">
            One-Tap Attendance Roll-Call • Competency Certification • Early Dropout Risk (DRI) Surveillance
          </p>
        </div>

        <div className="flex flex-wrap gap-3 no-print">
          <a
            href="/api/reports/export.csv"
            download="ullas_adult_literacy_report.csv"
            className="flex min-h-12 items-center gap-2 rounded-2xl bg-emerald-700 px-4 py-2.5 text-sm font-extrabold text-white shadow hover:bg-emerald-800"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </a>
          <button
            onClick={() => window.print()}
            className="flex min-h-12 items-center gap-2 rounded-2xl border-2 border-slate-800 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-900 hover:bg-slate-100"
          >
            <Printer className="h-4 w-4" />
            <span>Print / PDF Summary</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-2xl border-2 border-emerald-600 bg-emerald-50 px-5 py-3 text-base font-bold text-emerald-950 no-print">
          {toast}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-600">
            <Users className="h-5 w-5 text-teal-700" />
            <span>Active Learners</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">{learners.length}</p>
        </div>
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <AlertTriangle className="h-5 w-5 text-rose-700" />
            <span>High-Risk DRI (≥0.65)</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-rose-800">{highRiskLearners.length}</p>
        </div>
        <div className="rounded-2xl border bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-600">
            <Clock className="h-5 w-5 text-amber-600" />
            <span>Avg Habit Streak</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">{avgStreak} days</p>
        </div>
        <div className="rounded-2xl border bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-600">
            <Award className="h-5 w-5 text-emerald-700" />
            <span>Verified Badges</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">{totalMilestones}</p>
        </div>
      </div>

      {/* Early Dropout Risk (DRI) Alert Panel */}
      {highRiskLearners.length > 0 && (
        <div className="rounded-3xl border-2 border-rose-500 bg-rose-50 p-5 space-y-3">
          <div className="flex items-center gap-2 text-lg font-extrabold text-rose-950">
            <AlertTriangle className="h-6 w-6 text-rose-700" />
            <span>High-Priority Dropout Risk Alerts (DRI ≥ 0.65)</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {highRiskLearners.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-white p-4"
              >
                <div>
                  <p className="text-base font-extrabold text-slate-900">
                    {l.name}{' '}
                    <span className="ml-1 rounded-lg bg-rose-600 px-2 py-0.5 text-xs text-white">
                      DRI {l.dri_score.toFixed(2)}
                    </span>
                  </p>
                  <p className="text-xs font-semibold text-slate-600">
                    {l.dri_components?.consecutive_unexcused_absences || 0} consecutive absences •
                    Attendance {(l.dri_components?.attendance_ratio * 100).toFixed(0)}%
                  </p>
                  {l.last_counseling_at && (
                    <p className="mt-1 text-xs font-bold text-emerald-800">
                      ✓ Follow-up logged
                    </p>
                  )}
                </div>
                <button
                  onClick={() => handleLogCounseling(l.id, l.name)}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-800 no-print"
                >
                  <PhoneCall className="h-4 w-4" />
                  <span>Log Counseling Follow-Up</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Learner Roll-Call & Competency Sign-Off Table */}
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-sm overflow-x-auto">
        <h3 className="mb-4 text-xl font-extrabold text-slate-900">
          One-Tap Attendance Roll-Call & Competency Sign-Off
        </h3>

        {loading ? (
          <p className="py-6 text-center font-bold text-slate-500">Loading learners...</p>
        ) : (
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-slate-200 text-xs font-extrabold uppercase text-slate-600">
                <th className="py-3 pr-4">Learner</th>
                <th className="py-3 pr-4">Streak / Grace</th>
                <th className="py-3 pr-4">DRI Score</th>
                <th className="py-3 pr-4">Today&apos;s Roll-Call</th>
                <th className="py-3">Verified Competencies</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {learners.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="py-4 pr-4">
                    <p className="text-base font-extrabold text-slate-900">{l.name}</p>
                    <p className="text-xs font-semibold text-slate-600">
                      Age {l.age} ({l.age_cohort}) • {l.primary_language.toUpperCase()} • {l.life_context}
                    </p>
                  </td>

                  <td className="py-4 pr-4">
                    <span className="inline-block rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-950">
                      🔥 {l.streak?.current_streak ?? 0}d
                    </span>
                    <p className="mt-1 text-xs font-semibold text-slate-600">
                      {l.streak?.grace_tokens_remaining ?? 2} grace left
                    </p>
                  </td>

                  <td className="py-4 pr-4">
                    <span
                      className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                        l.high_priority_alert
                          ? 'bg-rose-600 text-white'
                          : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {l.dri_score.toFixed(2)} {l.high_priority_alert ? 'ALERT' : 'OK'}
                    </span>
                  </td>

                  <td className="py-4 pr-4">
                    <div className="flex gap-1.5 no-print">
                      {[
                        { status: 'PRESENT', label: 'Present', icon: CheckCircle2, cls: 'bg-emerald-700 text-white' },
                        { status: 'ABSENT', label: 'Absent', icon: XCircle, cls: 'bg-rose-700 text-white' },
                        { status: 'EXCUSED', label: 'Excused', icon: Clock, cls: 'bg-amber-500 text-slate-950' },
                      ].map((btn) => {
                        const Icon = btn.icon;
                        const active = l.today_attendance === btn.status;
                        return (
                          <button
                            key={btn.status}
                            onClick={() => handleRollcall(l.id, l.name, btn.status)}
                            className={`flex min-h-11 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition ${
                              active
                                ? `${btn.cls} ring-2 ring-slate-900`
                                : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-200'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{btn.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    {l.today_attendance && (
                      <p className="mt-1 text-xs font-bold text-slate-600">
                        Marked: {l.today_attendance}
                      </p>
                    )}
                  </td>

                  <td className="py-4">
                    <div className="flex flex-wrap gap-1.5">
                      {l.competencies?.map((c) => (
                        <button
                          key={c.milestone_id}
                          onClick={() =>
                            handleToggleCompetency(l.id, c.milestone_id, c.is_achieved)
                          }
                          className={`min-h-10 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                            c.is_achieved
                              ? 'border-emerald-600 bg-emerald-100 text-emerald-950'
                              : 'border-slate-300 bg-white text-slate-600 hover:border-slate-500'
                          }`}
                        >
                          {c.is_achieved ? '✓ ' : '+ '}
                          {c.competency_category}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
