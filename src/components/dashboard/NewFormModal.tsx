import React, { useEffect, useState } from 'react';
import { X, Calendar, FileText, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formService } from '../../services/formService';
import { Form } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { getErrorMessage } from '../../utils/errors';
import { fromDateTimeLocalValue } from '../../utils/dateTime';

interface NewFormModalProps {
  isOpen: boolean;
  initialMode?: 'manual' | 'ai';
  onClose: () => void;
  onFormCreated: (form: Form) => void;
}

export const NewFormModal: React.FC<NewFormModalProps> = ({
  isOpen,
  initialMode = 'manual',
  onClose,
  onFormCreated
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isEvent, setIsEvent] = useState(false);
  const [eventDate, setEventDate] = useState('');
  const [eventHour, setEventHour] = useState('');
  const [eventMinute, setEventMinute] = useState('');
  const [eventPeriod, setEventPeriod] = useState<'' | 'AM' | 'PM'>('');
  const [loading, setLoading] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTitle('');
    setDescription('');
    setIsEvent(false);
    setEventDate('');
    setEventHour('');
    setEventMinute('');
    setEventPeriod('');
    setLoading(false);
    setAiPrompt('');
    setAiLoading(false);
    if (initialMode === 'ai') {
      window.setTimeout(() => document.getElementById('ai-form-prompt')?.focus(), 50);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const handleGenerateWithAi = async () => {
    if (!user) {
      showToast('Please sign in before generating a form.', 'error');
      return;
    }
    if (!aiPrompt.trim()) {
      showToast('Describe the form you want AI to create.', 'error');
      return;
    }

    setAiLoading(true);
    try {
      const generated = await formService.generateFormFromPrompt(aiPrompt);
      const questions = (generated.questions || []).map((question, index) => ({
        id: generateUUID(),
        formId: '',
        title: String(question.title || `Question ${index + 1}`).trim(),
        description: String(question.description || '').trim(),
        type: question.type,
        required: Boolean(question.required),
        orderIndex: index,
        options: question.options || [],
        scaleMin: question.scaleMin,
        scaleMax: question.scaleMax,
        scaleMinLabel: question.scaleMinLabel,
        scaleMaxLabel: question.scaleMaxLabel
      }));

      const created = await formService.createForm({
        title: String(generated.title || 'Untitled Form').trim(),
        description: String(generated.description || '').trim(),
        status: 'draft',
        settings: {
          isPublic: true,
          requiresLogin: false,
          allowMultipleResponses: Boolean(generated.settings?.allowMultipleResponses),
          responseLimit: generated.settings?.responseLimit ?? null,
          deadline: generated.settings?.deadline ?? null,
          isEvent: Boolean(generated.settings?.isEvent),
          eventDate: generated.settings?.eventDate ?? null,
          eventVenue: String(generated.settings?.eventVenue || ''),
          eventCapacity: generated.settings?.eventCapacity ?? null
        },
        questions
      }, user);

      showToast('AI form generated as a draft. Review and publish it.', 'success');
      onFormCreated(created);
      onClose();
    } catch (error) {
      showToast(getErrorMessage(error, 'Could not generate the form.'), 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) {
      showToast('Please sign in before creating a form.', 'error');
      return;
    }

    const hasEventDateTime = Boolean(eventDate || eventHour || eventMinute || eventPeriod);
    const hasCompleteEventDateTime = Boolean(eventDate && eventHour && eventMinute && eventPeriod);
    if (isEvent && hasEventDateTime && !hasCompleteEventDateTime) {
      showToast('Choose the event date and a complete time, including AM or PM.', 'error');
      return;
    }

    const hour24 = (Number(eventHour) % 12) + (eventPeriod === 'PM' ? 12 : 0);
    const selectedEventDate = isEvent && hasCompleteEventDateTime
      ? fromDateTimeLocalValue(
          `${eventDate}T${String(hour24).padStart(2, '0')}:${eventMinute}`
        )
      : null;
    if (isEvent && hasCompleteEventDateTime && !selectedEventDate) {
      showToast('Choose a valid event date and time.', 'error');
      return;
    }

    setLoading(true);
    try {
      const created = await formService.createForm(
        {
          title: title.trim() || (isEvent ? 'Untitled Event Registration' : 'Untitled Form'),
          description: description.trim(),
          status: 'draft',
          settings: {
            isPublic: true,
            requiresLogin: false,
            allowMultipleResponses: false,
            isEvent,
            eventDate: selectedEventDate,
            eventVenue: isEvent ? 'Main Campus Hall' : '',
            eventCapacity: isEvent ? 100 : null
          },
          questions: isEvent
            ? [
                {
                  id: generateUUID(),
                  formId: '',
                  title: 'Attendance Mode',
                  type: 'multiple_choice',
                  required: true,
                  orderIndex: 0,
                  options: ['In-Person', 'Online / Virtual']
                }
              ]
            : [
                {
                  id: generateUUID(),
                  formId: '',
                  title: 'Untitled Question',
                  type: 'short_answer',
                  required: false,
                  orderIndex: 0,
                  options: []
                }
              ]
        },
        user
      );

      showToast('Form created successfully.', 'success');
      onFormCreated(created);
      onClose();
    } catch (error) {
      showToast(getErrorMessage(error, 'Failed to create form.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 px-3 py-4 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-form-title"
        className="animate-in fade-in zoom-in-95 relative max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-100 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-4 sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 id="new-form-title" className="text-lg font-bold text-slate-900">
                {initialMode === 'ai' ? 'Create Form with AI' : 'Create New Form'}
              </h2>
              <p className="text-xs text-slate-500">
                {initialMode === 'ai'
                  ? 'Describe what you need, then review and publish the generated draft'
                  : 'Choose between a general form or an event registration'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-6">
          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4">
            <div className="mb-2 flex items-center gap-2 text-teal-900">
              <Sparkles className="h-4 w-4" />
              <label htmlFor="ai-form-prompt" className="text-xs font-bold">Generate with AI</label>
            </div>
            <textarea
              id="ai-form-prompt"
              rows={5}
              value={aiPrompt}
              onChange={event => setAiPrompt(event.target.value)}
              placeholder="Example: Create an event registration form for the 2026 Tech Symposium with name, email, attendance mode, dietary preferences, and payment status."
              className="w-full resize-none rounded-lg border border-teal-200 bg-white px-3.5 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                'Event registration',
                'Customer feedback',
                'Job application'
              ].map(example => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setAiPrompt(
                    example === 'Event registration'
                      ? 'Create an event registration form with name, email, attendance mode, dietary preferences, and participant requirements'
                      : example === 'Customer feedback'
                        ? 'Create a customer feedback form with overall rating, service quality, most useful feature, and improvement suggestions'
                        : 'Create a professional job application form with personal details, education, experience, skills, and portfolio'
                  )}
                  className="rounded-full border border-teal-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-teal-700 transition hover:border-teal-400 hover:bg-teal-50"
                >
                  {example}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleGenerateWithAi()}
              disabled={aiLoading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiLoading ? 'Generating draft...' : 'Generate & Open Draft'}
            </button>
          </div>

          {initialMode === 'manual' && (
            <>
              {/* Mode Selector Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setIsEvent(false)}
              className={`p-3.5 rounded-xl border text-left transition flex flex-col items-start gap-2 ${
                !isEvent
                  ? 'border-teal-600 bg-teal-50/40 text-teal-950 ring-1 ring-teal-600'
                  : 'border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <FileText className={`w-5 h-5 ${!isEvent ? 'text-teal-600' : 'text-slate-400'}`} />
              <div>
                <p className="text-xs font-bold">Standard Form</p>
                <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                  Surveys, quizzes, applications, and general feedback
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsEvent(true)}
              className={`p-3.5 rounded-xl border text-left transition flex flex-col items-start gap-2 ${
                isEvent
                  ? 'border-teal-600 bg-teal-50/40 text-teal-950 ring-1 ring-teal-600'
                  : 'border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <Calendar className={`w-5 h-5 ${isEvent ? 'text-teal-600' : 'text-slate-400'}`} />
              <div>
                <p className="text-xs font-bold">Event Registration</p>
                <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                  Workshops, hackathons, seminars with attendance check-in
                </p>
              </div>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isEvent ? 'Event Title' : 'Form Title'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder={isEvent ? 'e.g. Annual Tech Symposium 2026' : 'e.g. Student Experience Survey'}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description (Optional)</label>
            <textarea
              rows={3}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Provide a brief explanation or instructions for respondents..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none resize-none"
            />
          </div>

          {isEvent && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label htmlFor="new-event-date" className="block text-xs font-semibold text-slate-700">
                Event Date (Optional)
                <input
                  id="new-event-date"
                  type="date"
                  value={eventDate}
                  onChange={event => setEventDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </label>
              <div>
                <span className="block text-xs font-semibold text-slate-700">Event Time (12-hour, optional)</span>
                <div className="mt-1 flex items-center gap-1.5">
                  <select
                    aria-label="Event hour"
                    value={eventHour}
                    onChange={event => setEventHour(event.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="">Hour</option>
                    {Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0')).map(hour => (
                      <option key={hour} value={hour}>{hour}</option>
                    ))}
                  </select>
                  <span aria-hidden="true">:</span>
                  <select
                    aria-label="Event minute"
                    value={eventMinute}
                    onChange={event => setEventMinute(event.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="">Min</option>
                    {Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0')).map(minute => (
                      <option key={minute} value={minute}>{minute}</option>
                    ))}
                  </select>
                  <select
                    aria-label="AM or PM"
                    value={eventPeriod}
                    onChange={event => {
                      const period = event.target.value;
                      setEventPeriod(period === 'AM' || period === 'PM' ? period : '');
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="">AM/PM</option>
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>
            </div>
          )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {loading ? 'Creating...' : 'Create & Open Builder'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
