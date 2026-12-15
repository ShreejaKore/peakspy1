import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Mic,
  PhoneCall,
  Printer,
  RefreshCw,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import { trackerApi } from '../api';

export default function CoordinatorDashboard() {
  const [learners, setLearners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [toast, setToast] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [listeningCmd, setListeningCmd] = useState(false);
  const [expandedLearnerId, setExpandedLearnerId] = useState(null);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    setSyncing(true);
    try {
      const res = await trackerApi.listLearners();
      setLearners(res.learners || []);
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadData();
    const onFocus = () => loadData(true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const handleRollcall = async (profileId, name, status) => {
    await trackerApi.rollcall({ profile_id: profileId, status });
    showToast(`Marked ${name} as ${status} — Streak, DRI & CSV synced.`);
    await loadData(true);
  };

  const executeTextOrVoiceCommand = async (rawCmd) => {
    const cmd = String(rawCmd || '').trim();
    if (!cmd) return;
    const low = cmd.toLowerCase();

    if (low === 'clear' || low === 'reset' || low === 'show all') {
      setSearchQuery('');
      showToast('Showing all learners.');
      return;
    }
    if (low.includes('high risk') || low.includes('alert')) {
      setSearchQuery('high-risk');
      showToast('Filtered to High-Risk DRI alerts.');
      return;
    }
    if (low.startsWith('search ') || low.startsWith('filter ')) {
      const term = cmd.replace(/^(search|filter)\s+/i, '').trim();
      setSearchQuery(term);
      showToast(`Filtered learners by "${term}"`);
      return;
    }

    // Parse "mark <name> present/absent/excused"
    const markMatch = low.match(/mark\s+(.+?)\s+(present|absent|excused)/i);
    if (markMatch) {
      const targetName = markMatch[1].trim();
      const targetStatus = markMatch[2].toUpperCase();
      const matched = learners.find((l) => (l.name || '').toLowerCase().includes(targetName));
      if (matched) {
        await handleRollcall(matched.id, matched.name, targetStatus);
        return;
      }
      showToast(`No learner matching "${targetName}" found.`);
      return;
    }

    // Default: apply as instant live search filter
    setSearchQuery(cmd);
    showToast(`Filtered learners by "${cmd}"`);
  };

  const handleVoiceCommand = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showToast('English Voice Recognition requires Chrome or Edge.');
      return;
    }
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListeningCmd(true);
    rec.onresult = async (e) => {
      const transcript = (e.results[0]?.[0]?.transcript || '').trim();
      setListeningCmd(false);
      await executeTextOrVoiceCommand(transcript);
    };
    rec.onerror = () => setListeningCmd(false);
    rec.onend = () => setListeningCmd(false);
    rec.start();
  };

  const handleToggleCompetency = async (profileId, milestoneId, current) => {
    await trackerApi.toggleCompetency({
      profile_id: profileId,
      milestone_id: milestoneId,
      is_achieved: !current,
    });
    showToast('Competency milestone updated & CSV synced.');
    await loadData(true);
  };

  const handleLogCounseling = async (profileId, name) => {
    await trackerApi.logCounseling({
      profile_id: profileId,
      notes: `Volunteer phone/home follow-up logged for ${name}. Offered flexible evening slot.`,
    });
    showToast(`Counseling follow-up logged for ${name}.`);
    await loadData(true);
  };

  const filteredLearners = learners.filter((l) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (q === 'high-risk') return Boolean(l.high_priority_alert);
    const topics = (l.progress_summary?.today_topics_learned || []).join(' ').toLowerCase();
    return (
      (l.name || '').toLowerCase().includes(q) ||
      (l.age_cohort || '').toLowerCase().includes(q) ||
      (l.life_context || '').toLowerCase().includes(q) ||
      topics.includes(q)
    );
  });

  const highRiskLearners = learners.filter((l) => l.high_priority_alert);
  const avgStreak = learners.length
    ? (learners.reduce((acc, l) => acc + (l.streak?.current_streak || 0), 0) / learners.length).toFixed(1)
    : '0.0';
  const totalMilestones = learners.reduce(
    (acc, l) => acc + (l.competencies?.filter((c) => c.is_achieved).length || 0),
    0
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Unified Warm Paper & Terracotta Hero Header (Matches Learner UI) */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--color-primary)]">
            English-Only Volunteer Portal • Cohort BLR_RURAL_B1
          </span>
          <h2 className="mt-2 text-3xl font-black tracking-tight text-[var(--text-primary)]">
            Volunteer &amp; Coordinator Dashboard
          </h2>
          <p className="mt-1 text-sm font-semibold text-[var(--text-secondary)]">
            Live Attendance Roll-Call • Daily Learning Progress • Synced Cohort CSV
            {lastSyncedAt && <span className="ml-2 text-xs opacity-75">(Synced {lastSyncedAt})</span>}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 no-print">
          <button
            type="button"
            onClick={() => loadData(true)}
            className="flex min-h-11 items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)] hover:opacity-90 transition"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>Sync Now</span>
          </button>
          <a
            href={`/api/reports/export.csv?t=${Date.now()}`}
            download="fluent_synced_learner_report.csv"
            className="flex min-h-11 items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition"
            style={{ backgroundColor: 'var(--color-primary)' }}
          >
            <Download className="h-4 w-4" />
            <span>Export Synced CSV</span>
          </a>
          <button
            onClick={() => window.print()}
            className="flex min-h-11 items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
          >
            <Printer className="h-4 w-4" />
            <span>Print / PDF Summary</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-5 py-3 text-sm font-extrabold text-[var(--text-primary)] no-print">
          {toast}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-[var(--text-secondary)]">
            <Users className="h-4 w-4 text-[var(--color-primary)]" />
            <span>Active Learners</span>
          </div>
          <p className="mt-2 text-3xl font-black text-[var(--text-primary)]">{learners.length}</p>
        </div>
        <div className="rounded-3xl border border-rose-500/30 bg-rose-500/10 p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4" />
            <span>High-Risk DRI (≥0.65)</span>
          </div>
          <p className="mt-2 text-3xl font-black text-rose-600 dark:text-rose-400">{highRiskLearners.length}</p>
        </div>
        <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-[var(--text-secondary)]">
            <Clock className="h-4 w-4 text-[var(--color-accent)]" />
            <span>Avg Habit Streak</span>
          </div>
          <p className="mt-2 text-3xl font-black text-[var(--text-primary)]">{avgStreak} days</p>
        </div>
        <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-[var(--text-secondary)]">
            <Award className="h-4 w-4 text-[var(--color-primary)]" />
            <span>Verified Badges</span>
          </div>
          <p className="mt-2 text-3xl font-black text-[var(--text-primary)]">{totalMilestones}</p>
        </div>
      </div>

      {/* Early Dropout Risk Alerts */}
      {highRiskLearners.length > 0 && (
        <div className="rounded-3xl border-2 border-rose-500/50 bg-rose-500/5 p-5 space-y-3">
          <div className="flex items-center gap-2 text-base font-extrabold text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
            <span>High-Priority Dropout Risk Alerts (DRI ≥ 0.65)</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {highRiskLearners.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
              >
                <div>
                  <p className="text-base font-extrabold text-[var(--text-primary)]">
                    {l.name}{' '}
                    <span className="ml-1 rounded-lg bg-rose-600 px-2 py-0.5 text-xs text-white">
                      DRI {l.dri_score.toFixed(2)}
                    </span>
                  </p>
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {l.dri_components?.consecutive_unexcused_absences || 0} consecutive absences • Attendance{' '}
                    {(l.dri_components?.attendance_ratio * 100).toFixed(0)}%
                  </p>
                  {l.last_counseling_at && (
                    <p className="mt-1 text-xs font-bold text-emerald-600">✓ Follow-up logged</p>
                  )}
                </div>
                <button
                  onClick={() => handleLogCounseling(l.id, l.name)}
                  className="flex min-h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-700 no-print"
                >
                  <PhoneCall className="h-4 w-4" />
                  <span>Log Counseling Follow-Up</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* English Speech & Text Recognition Command Bar + Learner Table */}
      <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-sm space-y-4 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <h3 className="text-xl font-black text-[var(--text-primary)]">
            Attendance Roll-Call &amp; Daily Learning Progress Tracker
          </h3>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') executeTextOrVoiceCommand(searchQuery);
                }}
                placeholder='Search name/topic or type "Mark Shreeja present"'
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2 pl-9 pr-3 text-xs font-bold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
              />
            </div>
            <button
              type="button"
              onClick={handleVoiceCommand}
              className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition ${
                listeningCmd ? 'animate-pulse bg-rose-600' : ''
              }`}
              style={!listeningCmd ? { backgroundColor: 'var(--color-accent)' } : undefined}
              title='Say e.g. "Mark Shreeja present" or "Search Lakshmi"'
            >
              <Mic className="h-4 w-4" />
              <span>{listeningCmd ? 'Listening (en-IN)...' : 'English Voice Command'}</span>
            </button>
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center font-bold text-[var(--text-secondary)]">Syncing learner profiles...</p>
        ) : (
          <table className="w-full min-w-[1040px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs font-extrabold uppercase text-[var(--text-secondary)]">
                <th className="py-3 pr-4">Learner</th>
                <th className="py-3 pr-4">Streak / DRI</th>
                <th className="py-3 pr-4">Today&apos;s Roll-Call</th>
                <th className="py-3 pr-4">Daily Progress Tracker</th>
                <th className="py-3">Verified Competencies</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredLearners.map((l) => {
                const prog = l.progress_summary || {};
                const dailyEntries = Object.entries(prog.daily_activity_log || {}).sort(([a], [b]) => b.localeCompare(a));
                const isExpanded = expandedLearnerId === l.id;

                return (
                  <tr key={l.id} className="align-top">
                    <td className="py-4 pr-4">
                      <p className="text-base font-extrabold text-[var(--text-primary)]">{l.name}</p>
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">
                        Age {l.age} ({l.age_cohort}) • {l.life_context}
                      </p>
                    </td>

                    <td className="py-4 pr-4 space-y-1.5">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="inline-block rounded-lg bg-amber-500/15 px-2 py-0.5 text-xs font-extrabold text-[var(--color-accent)]">
                          🔥 {l.streak?.current_streak ?? 0}d
                        </span>
                        <span
                          className={`inline-block rounded-lg px-2 py-0.5 text-xs font-extrabold ${
                            l.high_priority_alert
                              ? 'bg-rose-600 text-white'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          DRI {l.dri_score.toFixed(2)} {l.high_priority_alert ? 'ALERT' : 'OK'}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        {l.streak?.grace_tokens_remaining ?? 2} grace shields left
                      </p>
                    </td>

                    <td className="py-4 pr-4">
                      <div className="flex flex-wrap gap-1.5 no-print">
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
                              className={`flex min-h-10 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-extrabold transition ${
                                active
                                  ? `${btn.cls} ring-2 ring-[var(--text-primary)]`
                                  : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              <span>{btn.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      {l.today_attendance && (
                        <p className="mt-1 text-xs font-bold text-[var(--text-secondary)]">
                          Marked: {l.today_attendance}
                        </p>
                      )}
                    </td>

                    {/* Daily Progress Tracker Column */}
                    <td className="py-4 pr-4 min-w-[290px]">
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between font-bold text-[var(--text-primary)]">
                          <span>🕒 In: {prog.today_login_time || '—'}</span>
                          <span>Out: {prog.today_logout_time || '—'}</span>
                        </div>
                        <div className="flex items-center gap-2 font-extrabold text-[var(--color-primary)]">
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>
                            {prog.today_lessons_completed ?? 0} today • {prog.total_lessons_completed ?? 0} total •{' '}
                            {prog.today_duration_mins ?? 0}m • {prog.avg_quiz_accuracy_pct ?? 0}% quiz
                          </span>
                        </div>
                        {prog.today_topics_learned?.length > 0 ? (
                          <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Today: {prog.today_topics_learned.join(', ')}
                          </p>
                        ) : (
                          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                            No completed lessons recorded today yet.
                          </p>
                        )}

                        {dailyEntries.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedLearnerId(isExpanded ? null : l.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[var(--color-accent)] hover:underline"
                          >
                            {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            <span>
                              {isExpanded ? 'Hide Daily History' : `View Daily Log (${dailyEntries.length} day${dailyEntries.length > 1 ? 's' : ''})`}
                            </span>
                          </button>
                        )}

                        {isExpanded && (
                          <div className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                            {dailyEntries.map(([dayKey, entry]) => (
                              <div key={dayKey} className="rounded-xl bg-[var(--bg-card)] p-2 text-[11px] border border-[var(--border-subtle)]">
                                <p className="font-extrabold text-[var(--text-primary)]">
                                  {dayKey} • In {entry.login_time || '—'} / Out {entry.logout_time || entry.last_active_time || '—'} ({entry.duration_mins || 0}m)
                                </p>
                                <p className="font-semibold text-[var(--text-secondary)]">
                                  Lessons: {entry.lessons_completed || 0}
                                  {entry.topics_learned?.length
                                    ? ` — ${entry.topics_learned.map((t) => `${t.title}${t.quiz_score ? ` [${t.quiz_score}]` : ''}`).join(', ')}`
                                    : ''}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {l.competencies?.map((c) => (
                          <button
                            key={c.milestone_id}
                            onClick={() => handleToggleCompetency(l.id, c.milestone_id, c.is_achieved)}
                            className={`min-h-9 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                              c.is_achieved
                                ? 'border-emerald-600 bg-emerald-500/15 text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--color-primary)]'
                            }`}
                          >
                            {c.is_achieved ? '✓ ' : '+ '}
                            {c.competency_category}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
