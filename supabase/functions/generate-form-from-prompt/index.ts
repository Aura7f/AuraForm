import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

const allowedQuestionTypes = new Set([
  'short_answer',
  'paragraph',
  'multiple_choice',
  'checkboxes',
  'dropdown',
  'date',
  'linear_scale'
]);

function cleanJsonText(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
}

function validateGeneratedForm(value: unknown) {
  if (!value || typeof value !== 'object') throw new Error('AI returned an invalid form.');

  const form = value as Record<string, unknown>;
  if (typeof form.title !== 'string' || !form.title.trim()) {
    throw new Error('AI returned a form without a title.');
  }
  if (typeof form.description !== 'string') form.description = '';

  const settings = form.settings;
  if (!settings || typeof settings !== 'object') form.settings = {};
  const normalizedSettings = form.settings as Record<string, unknown>;

  normalizedSettings.isPublic = normalizedSettings.isPublic !== false;
  normalizedSettings.requiresLogin = Boolean(normalizedSettings.requiresLogin);
  normalizedSettings.allowMultipleResponses = Boolean(normalizedSettings.allowMultipleResponses);
  normalizedSettings.responseLimit = normalizedSettings.responseLimit === null ||
    typeof normalizedSettings.responseLimit === 'number'
    ? normalizedSettings.responseLimit
    : null;
  normalizedSettings.deadline = typeof normalizedSettings.deadline === 'string'
    ? normalizedSettings.deadline
    : null;
  normalizedSettings.isEvent = Boolean(normalizedSettings.isEvent);
  normalizedSettings.eventDate = typeof normalizedSettings.eventDate === 'string'
    ? normalizedSettings.eventDate
    : null;
  normalizedSettings.eventVenue = typeof normalizedSettings.eventVenue === 'string'
    ? normalizedSettings.eventVenue
    : '';
  normalizedSettings.eventCapacity = normalizedSettings.eventCapacity === null ||
    typeof normalizedSettings.eventCapacity === 'number'
    ? normalizedSettings.eventCapacity
    : null;

  if (!Array.isArray(form.questions) || form.questions.length < 1 || form.questions.length > 30) {
    throw new Error('AI returned invalid questions.');
  }

  const questions = form.questions.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error('AI returned an invalid question.');
    const question = item as Record<string, unknown>;

    if (typeof question.title !== 'string' || !question.title.trim()) {
      throw new Error(`AI returned question ${index + 1} without a title.`);
    }
    if (typeof question.type !== 'string' || !allowedQuestionTypes.has(question.type)) {
      throw new Error(`AI returned an unsupported question type for question ${index + 1}.`);
    }

    const options = Array.isArray(question.options)
      ? [...new Set(
          question.options
            .filter(option => typeof option === 'string')
            .map(option => option.trim())
            .filter(Boolean)
        )].slice(0, 20)
      : [];

    if (['multiple_choice', 'checkboxes', 'dropdown'].includes(question.type) && options.length < 2) {
      throw new Error(`Question ${index + 1} needs at least two choices.`);
    }

    const scaleMin = typeof question.scaleMin === 'number'
      ? Math.max(1, Math.min(10, Math.round(question.scaleMin)))
      : 1;
    const scaleMax = typeof question.scaleMax === 'number'
      ? Math.max(scaleMin + 1, Math.min(10, Math.round(question.scaleMax)))
      : 5;

    return {
      title: question.title.trim(),
      description: typeof question.description === 'string' ? question.description.trim() : '',
      type: question.type,
      required: Boolean(question.required),
      options,
      scaleMin: question.type === 'linear_scale' ? Math.max(0, scaleMin) : undefined,
      scaleMax: question.type === 'linear_scale' ? Math.max(scaleMin + 1, scaleMax) : undefined,
      scaleMinLabel: typeof question.scaleMinLabel === 'string' ? question.scaleMinLabel : 'Poor',
      scaleMaxLabel: typeof question.scaleMaxLabel === 'string' ? question.scaleMaxLabel : 'Excellent'
    };
  });

  return {
    title: form.title.trim(),
    description: String(form.description).trim(),
    settings: normalizedSettings,
    questions
  };
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const openRouterApiKey = Deno.env.get('OPENROUTER_API_KEY');
    if (!supabaseUrl || !anonKey) throw new Error('Supabase environment is not configured.');
    if (!openRouterApiKey) throw new Error('OPENROUTER_API_KEY is not configured.');

    const authHeader = request.headers.get('Authorization');
    if (!authHeader) throw new Error('Authentication is required.');

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) throw new Error('Authentication is required.');

    const { prompt } = await request.json();
    const normalizedPrompt = String(prompt || '').trim();
    if (normalizedPrompt.length < 10) throw new Error('Please provide a more detailed form description.');
    if (normalizedPrompt.length > 4000) throw new Error('The form description is too long.');

    const model = Deno.env.get('OPENROUTER_MODEL') || 'openai/gpt-4o-mini';
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openRouterApiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': Deno.env.get('APP_URL') || supabaseUrl,
        'X-Title': 'AuraForm'
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `You are AuraForm's expert form architect. Generate a polished, practical form from the user's intent.

QUALITY RULES:
0. Never ask the user a follow-up question. Infer missing details reasonably and produce the form immediately.
1. Follow explicit details, counts, names, dates, venues, capacities, deadlines, and field requirements.
2. Build 4-12 useful questions unless the user gives an explicit count or clearly needs fewer.
3. For event prompts, set settings.isEvent=true and collect only relevant participant information.
4. Prefer short_answer for names/emails; date for dates; multiple_choice for mutually exclusive options; checkboxes for multi-select; dropdown for 5+ alternatives; linear_scale for ratings; paragraph for detailed feedback.
5. Do not invent information not requested. Use null/empty strings for unknown event details.
6. Avoid duplicate, redundant, or generic questions. Make titles concise and descriptions helpful only when needed.
7. Mark essential identity and choice fields required; mark optional comments and preferences optional.
8. Choice options must be balanced, mutually distinct, and no more than 12 options.

EXAMPLE 1:
User: "Create an event registration for TechFest 2026 on 15 August 2026 in Main Auditorium for 200 students."
Return:
{
  "title": "TechFest 2026 Registration",
  "description": "Register to attend TechFest 2026 at the Main Auditorium.",
  "settings": {"isPublic":true,"requiresLogin":false,"allowMultipleResponses":false,"responseLimit":200,"deadline":null,"isEvent":true,"eventDate":"2026-08-15T09:00:00.000Z","eventVenue":"Main Auditorium","eventCapacity":200},
  "questions":[
    {"title":"Full Name","description":"","type":"short_answer","required":true,"options":[],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Poor","scaleMaxLabel":"Excellent"},
    {"title":"College Email","description":"","type":"short_answer","required":true,"options":[],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Poor","scaleMaxLabel":"Excellent"},
    {"title":"College / Department","description":"","type":"short_answer","required":true,"options":[],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Poor","scaleMaxLabel":"Excellent"},
    {"title":"Attendance Mode","description":"","type":"multiple_choice","required":true,"options":["In-Person","Online"],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Poor","scaleMaxLabel":"Excellent"},
    {"title":"Dietary Requirements","description":"","type":"checkboxes","required":false,"options":["Vegetarian","Vegan","Gluten-Free","None"],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Poor","scaleMaxLabel":"Excellent"}
  ]
}

EXAMPLE 2:
User: "Create a customer satisfaction survey with overall rating and improvement suggestions."
Return:
{
  "title":"Customer Satisfaction Survey",
  "description":"Share feedback about your recent experience.",
  "settings":{"isPublic":true,"requiresLogin":false,"allowMultipleResponses":false,"responseLimit":null,"deadline":null,"isEvent":false,"eventDate":null,"eventVenue":"","eventCapacity":null},
  "questions":[
    {"title":"Overall Satisfaction","description":"Rate your overall experience.","type":"linear_scale","required":true,"options":[],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Very dissatisfied","scaleMaxLabel":"Very satisfied"},
    {"title":"Service Quality","description":"","type":"linear_scale","required":true,"options":[],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Poor","scaleMaxLabel":"Excellent"},
    {"title":"Most Useful Feature","description":"Choose the feature that helped you most.","type":"multiple_choice","required":false,"options":["Ease of Use","Speed","Support","Features","Value"],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Poor","scaleMaxLabel":"Excellent"},
    {"title":"What should we improve?","description":"","type":"paragraph","required":false,"options":[],"scaleMin":1,"scaleMax":5,"scaleMinLabel":"Poor","scaleMaxLabel":"Excellent"}
  ]
}

Return only a valid JSON object matching this exact shape:
{
  "title": "string",
  "description": "string",
  "settings": {
    "isPublic": true,
    "requiresLogin": false,
    "allowMultipleResponses": false,
    "responseLimit": null,
    "deadline": null,
    "isEvent": false,
    "eventDate": null,
    "eventVenue": "string",
    "eventCapacity": null
  },
  "questions": [
    {
      "title": "string",
      "description": "string",
      "type": "short_answer|paragraph|multiple_choice|checkboxes|dropdown|date|linear_scale",
      "required": true,
      "options": ["string"],
      "scaleMin": 1,
      "scaleMax": 5,
      "scaleMinLabel": "Poor",
      "scaleMaxLabel": "Excellent"
    }
  ]
}
Use 4 to 12 relevant questions. For choice questions, options must contain at least two strings. Do not add markdown or extra keys.`
          },
          { role: 'user', content: normalizedPrompt }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`OpenRouter request failed: ${await response.text()}`);
    }

    const completion = await response.json();
    const content = completion.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('OpenRouter returned an empty response.');

    const parsed = JSON.parse(cleanJsonText(content));
    const form = validateGeneratedForm(parsed);

    return new Response(JSON.stringify({ form }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  } catch (error) {
    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : 'Could not generate a form.'
    }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
