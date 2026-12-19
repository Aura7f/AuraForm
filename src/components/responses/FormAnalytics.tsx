import React, { useMemo, useState } from 'react';
import { BarChart3, CalendarDays, Download, FileText, PieChart, Search, Sparkles, Users } from 'lucide-react';
import { Form, FormResponse, Question } from '../../types';
import { exportResponsesToCsv } from '../../utils/exportCsv';

interface FormAnalyticsProps {
  form: Form;
  responses: FormResponse[];
  onExportPdf?: () => void;
}

type DateFilter = 'all' | 'today' | '7d' | '30d' | 'custom';

const colors = ['#14b8a6', '#22c55e', '#6366f1', '#f59e0b', '#ec4899', '#38bdf8'];

function normalizeAnswer(value: FormResponse['answers'][string]): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (value === undefined || value === null || value === '') return [];
  return [String(value)];
}

export const FormAnalytics: React.FC<FormAnalyticsProps> = ({ form, responses, onExportPdf }) => {
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  const filteredResponses = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const query = search.trim().toLowerCase();

    return responses.filter(response => {
      const submitted = new Date(response.submittedAt);
      const submittedTime = submitted.getTime();
      let matchesDate = true;

      if (dateFilter === 'today') matchesDate = submittedTime >= startOfToday;
      if (dateFilter === '7d') matchesDate = submittedTime >= now.getTime() - 7 * 24 * 60 * 60 * 1000;
      if (dateFilter === '30d') matchesDate = submittedTime >= now.getTime() - 30 * 24 * 60 * 60 * 1000;
      if (dateFilter === 'custom') {
        if (dateFrom) matchesDate = submitted >= new Date(`${dateFrom}T00:00:00`);
        if (matchesDate && dateTo) matchesDate = submitted <= new Date(`${dateTo}T23:59:59`);
      }

      if (!matchesDate) return false;
      if (!query) return true;

      return (
        response.respondentEmail?.toLowerCase().includes(query) ||
        response.participantName?.toLowerCase().includes(query) ||
        Object.values(response.answers).some(value =>
          normalizeAnswer(value).some(answer => answer.toLowerCase().includes(query))
        )
      );
    });
  }, [responses, dateFilter, dateFrom, dateTo, search]);

  const overview = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const total = filteredResponses.length;
    const today = filteredResponses.filter(response => new Date(response.submittedAt) >= startOfToday).length;
    const requiredQuestions = (form.questions || []).filter(question => question.required);
    const completed = filteredResponses.filter(response =>
      requiredQuestions.every(question => {
        const value = response.answers[question.id];
        return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== '';
      })
    ).length;
    const unique = new Set(
      filteredResponses
        .map(response => response.respondentId || response.respondentEmail)
        .filter((value): value is string => Boolean(value))
    ).size;

    return {
      total,
      today,
      completionRate: total ? Math.round((completed / total) * 100) : 0,
      unique
    };
  }, [filteredResponses, form.questions]);

  const insights = useMemo(() => {
    if (!filteredResponses.length) return [];

    const findings: string[] = [];
    findings.push(`${filteredResponses.length} responses are included in the current analytics view.`);

    (form.questions || []).forEach(question => {
      const values = filteredResponses.flatMap(response => normalizeAnswer(response.answers[question.id]));
      if (!values.length) return;

      if (['multiple_choice', 'checkboxes', 'dropdown'].includes(question.type)) {
        const counts = values.reduce<Record<string, number>>((result, value) => {
          result[value] = (result[value] || 0) + 1;
          return result;
        }, {});
        const [topValue, topCount] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];
        if (topValue) {
          findings.push(`For "${question.title}", "${topValue}" is the leading response (${topCount} selections).`);
        }
      }

      if (question.type === 'linear_scale') {
        const numbers = values.map(Number).filter(Number.isFinite);
        if (numbers.length) {
          const average = numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
          findings.push(`For "${question.title}", the average rating is ${average.toFixed(1)}.`);
        }
      }

      if (question.type === 'short_answer' || question.type === 'paragraph') {
        findings.push(`"${question.title}" received ${values.length} text responses across ${new Set(values.map(value => value.toLowerCase())).size} distinct answers.`);
      }
    });

    return findings;
  }, [filteredResponses, form.questions]);

  const exportPdf = () => {
    if (onExportPdf) onExportPdf();
    else window.print();
  };

  const renderChoiceChart = (question: Question, values: string[]) => {
    const counts = values.reduce<Record<string, number>>((result, value) => {
      result[value] = (result[value] || 0) + 1;
      return result;
    }, {});
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const total = values.length || 1;

    if (question.type === 'multiple_choice' || question.type === 'dropdown') {
      let offset = 0;
      const radius = 42;
      const circumference = 2 * Math.PI * radius;
      return (
        <div className="grid gap-5 sm:grid-cols-[180px_1fr] sm:items-center">
          <svg viewBox="0 0 100 100" role="img" aria-label={`Pie chart for ${question.title}`} className="mx-auto h-40 w-40">
            <circle cx="50" cy="50" r={radius} fill="transparent" stroke="#e2e8f0" strokeWidth="16" />
            {entries.map(([label, count], index) => {
              const fraction = count / total;
              const dash = fraction * circumference;
              const segment = (
                <circle
                  key={label}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="transparent"
                  stroke={colors[index % colors.length]}
                  strokeWidth="16"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 50 50)"
                />
              );
              offset += dash;
              return segment;
            })}
          </svg>
          <ChartLegend entries={entries} total={total} />
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {entries.map(([label, count], index) => (
          <div key={label}>
            <div className="mb-1 flex justify-between text-xs text-slate-600">
              <span className="truncate pr-3">{label}</span>
              <span>{count} ({Math.round((count / total) * 100)}%)</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full"
                style={{ width: `${(count / total) * 100}%`, backgroundColor: colors[index % colors.length] }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderQuestionChart = (question: Question) => {
    const values = filteredResponses.flatMap(response => normalizeAnswer(response.answers[question.id]));

    if (['multiple_choice', 'checkboxes', 'dropdown'].includes(question.type)) {
      if (!values.length) return <p className="text-xs text-slate-400">No answers in this date range.</p>;
      return renderChoiceChart(question, values);
    }

    if (question.type === 'linear_scale') {
      const counts = values.reduce<Record<string, number>>((result, value) => {
        result[value] = (result[value] || 0) + 1;
        return result;
      }, {});
      const min = question.scaleMin ?? 1;
      const max = question.scaleMax ?? 5;
      const scaleValues = Array.from({ length: max - min + 1 }, (_, index) => String(min + index));
      const peak = Math.max(1, ...scaleValues.map(value => counts[value] || 0));
      return (
        <div className="flex h-44 items-end gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 pb-3 pt-6">
          {scaleValues.map(value => (
            <div key={value} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-semibold text-teal-700">{counts[value] || 0}</span>
              <div
                className="w-full max-w-10 rounded-t-md bg-teal-600"
                style={{ height: `${((counts[value] || 0) / peak) * 100}%`, minHeight: counts[value] ? '8px' : '2px' }}
              />
              <span className="text-[10px] text-slate-500">{value}</span>
            </div>
          ))}
        </div>
      );
    }

    if (question.type === 'date') {
      const counts = values.reduce<Record<string, number>>((result, value) => {
        result[value] = (result[value] || 0) + 1;
        return result;
      }, {});
      const entries = Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]));
      const peak = Math.max(1, ...entries.map(([, count]) => count));
      if (!entries.length) return <p className="text-xs text-slate-400">No dates in this date range.</p>;
      return (
        <div className="flex h-44 items-end gap-2 overflow-x-auto rounded-xl border border-slate-100 bg-slate-50 px-3 pb-3 pt-6">
          {entries.map(([date, count]) => (
            <div key={date} className="flex h-full min-w-12 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-semibold text-teal-700">{count}</span>
              <div className="w-3 rounded-t-full bg-indigo-500" style={{ height: `${(count / peak) * 100}%`, minHeight: '8px' }} />
              <span className="text-[9px] text-slate-500">{date}</span>
            </div>
          ))}
        </div>
      );
    }

    if (question.type === 'short_answer' || question.type === 'paragraph') {
      const counts = values.reduce<Record<string, number>>((result, value) => {
        const normalized = value.trim();
        if (normalized) result[normalized] = (result[normalized] || 0) + 1;
        return result;
      }, {});
      const themes = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {themes.map(([theme, count]) => (
            <div key={theme} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="line-clamp-3 text-xs text-slate-700">{theme}</p>
              <span className="mt-2 inline-block rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                {count} mention{count === 1 ? '' : 's'}
              </span>
            </div>
          ))}
          {!themes.length && <p className="text-xs text-slate-400">No feedback in this date range.</p>}
        </div>
      );
    }

    return null;
  };

  return (
    <div id="analytics-print-area" className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Form analytics</h2>
          <p className="mt-1 text-xs text-slate-500">{filteredResponses.length} responses in this view</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1 lg:flex-none">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search responses..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-xs"
            />
          </div>
          <select value={dateFilter} onChange={event => setDateFilter(event.target.value as DateFilter)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
            <option value="all">All dates</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="custom">Custom range</option>
          </select>
          {dateFilter === 'custom' && (
            <>
              <input type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} className="rounded-lg border border-slate-300 px-2 py-2 text-xs" />
              <input type="date" value={dateTo} onChange={event => setDateTo(event.target.value)} className="rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            </>
          )}
          <button type="button" onClick={() => exportResponsesToCsv(form, form.questions || [], filteredResponses)} disabled={!filteredResponses.length} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button type="button" onClick={exportPdf} disabled={!filteredResponses.length} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
            <FileText className="h-3.5 w-3.5" /> PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Responses', value: overview.total, icon: Users },
          { label: 'Responses Today', value: overview.today, icon: CalendarDays },
          { label: 'Completion Rate', value: `${overview.completionRate}%`, icon: BarChart3 },
          { label: 'Unique Respondents', value: overview.unique, icon: PieChart }
        ].map(card => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <card.icon className="mb-3 h-4 w-4 text-teal-600" />
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{card.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-teal-200 bg-teal-50 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-teal-700" />
          <h3 className="text-sm font-bold text-teal-900">AI insights</h3>
        </div>
        {insights.length ? (
          <ul className="space-y-2">
            {insights.map((insight, index) => (
              <li key={index} className="flex gap-2 text-xs leading-5 text-teal-900">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                {insight}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-teal-800">No insights are available for the current filters.</p>
        )}
      </div>

      {(form.questions || []).length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">This form has no questions.</div>
      ) : (
        <div className="grid gap-4">
          {(form.questions || []).map((question, index) => (
            <div key={question.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{index + 1}. {question.title}</h3>
                  {question.description && <p className="mt-1 text-xs text-slate-500">{question.description}</p>}
                </div>
                <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase text-slate-500">
                  {question.type.replace('_', ' ')}
                </span>
              </div>
              {renderQuestionChart(question)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const ChartLegend: React.FC<{ entries: [string, number][]; total: number }> = ({ entries, total }) => (
  <div className="space-y-2">
    {entries.map(([label, count], index) => (
      <div key={label} className="flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-2 text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors[index % colors.length] }} />
          <span className="truncate">{label}</span>
        </span>
        <span className="font-semibold text-slate-500">{count} ({Math.round((count / total) * 100)}%)</span>
      </div>
    ))}
  </div>
);
