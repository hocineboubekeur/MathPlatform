'use client';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link'; // Imported for back navigation link
import { getSupabaseBrowserClient } from '../../../lib/supabaseBrowser';
import { MathBlock } from '@/components/MathBlock';

interface WorksheetPageProps {
  params: Promise<{ id: string }>;
}

interface WorksheetData {
  title: string;
  question: string;
  rubric: string;
}

export default function WorksheetPage({ params }: WorksheetPageProps) {
  // Safely unwrap Next.js 15 route parameters promise context
  const resolvedParams = use(params);
  const id = resolvedParams.id;

  const supabase = getSupabaseBrowserClient();
  const router = useRouter();

  // Theme states synced with master system parameters
  const [isDarkMode, setIsDarkMode] = useState(false);

  // Correction Mode Configuration: 'grading' or 'hint'
  const [correctionMode, setCorrectionMode] = useState<'grading' | 'hint'>('grading');

  const [worksheetData, setWorksheetData] = useState<WorksheetData | null>(null);
  const [fetching, setFetching] = useState(true);
  
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [gradingResult, setGradingResult] = useState<any | null>(null);
  const [lastSubmittedMode, setLastSubmittedMode] = useState<'grading' | 'hint'>('grading');
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Theme state initialization to prevent flickering hydration mismatches
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (savedTheme === 'dark' || (!savedTheme && systemPrefersDark)) {
      setIsDarkMode(true);
    }
  }, []);

  // 2. Fetch assignment records dynamically from public.content table
  useEffect(() => {
    async function fetchWorksheet() {
      try {
        const { data, error } = await supabase
          .from('content')
          .select('title, question, rubric')
          .eq('id', id)
          .single();

        if (error) throw error;
        setWorksheetData(data);
      } catch (err: any) {
        // FIXED: Expanded trace strings so Supabase PostgrestError properties aren't masked as an empty object '{}'
        console.error('Data retrieval failed. Details:', {
          message: err?.message,
          details: err?.details,
          hint: err?.hint,
          code: err?.code,
          requestedId: id
        });
        setErrorMsg(`Failed to load worksheet parameter definitions: ${err?.message || 'Row not found'}`);
      } finally {
        setFetching(false);
      }
    }

    if (id) {
      fetchWorksheet();
    }
  }, [id, supabase]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please upload an image file (JPG or PNG).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('File must be under 10MB.');
      return;
    }

    setErrorMsg('');
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async () => {
    if (!selectedFile || !worksheetData) return;
    setLoading(true);
    setErrorMsg('');
    setGradingResult(null);

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        router.push('/auth/sign-in');
        return;
      }

      const fileExt = selectedFile.name.split('.').pop() || 'jpg';
      const filePath = `submissions/${user.id}/${crypto.randomUUID()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('submissions')
        .upload(filePath, selectedFile, { upsert: false });

      if (uploadError) {
        setErrorMsg('Upload failed: ' + uploadError.message);
        return;
      }

      const res = await fetch('/api/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_image_path: filePath,
          original_question: worksheetData.question,
          grading_rubric: worksheetData.rubric,
          content_id: id,
          mode: correctionMode,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        setErrorMsg('Evaluation failed: ' + (errData.error ?? 'Unknown error'));
        return;
      }

      const data = await res.json();
      setGradingResult(data);
      setLastSubmittedMode(correctionMode);

    } catch (err: any) {
      setErrorMsg('Unexpected error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className={`${isDarkMode ? 'dark bg-gray-950 text-gray-100' : 'bg-gray-50 text-gray-900'} min-h-screen flex items-center justify-center transition-colors duration-200`}>
        <p className="text-sm font-medium animate-pulse text-gray-500 dark:text-gray-400">
          Loading assignment parameters from Supabase...
        </p>
      </div>
    );
  }

  return (
    <div className={`${isDarkMode ? 'dark bg-gray-950 text-gray-100' : 'bg-white text-gray-900'} min-h-screen transition-colors duration-200`}>
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        
        {/* FIXED: Dynamic Back navigation button row added perfectly */}
        <div className="flex items-center justify-between pt-2">
          <Link
            href="/"
            className="inline-flex items-center text-sm font-medium text-blue-600 dark:text-blue-400 hover:opacity-80 transition-opacity"
          >
            ← Back to Dashboard
          </Link>
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:opacity-80 transition-opacity"
            >
              {isDarkMode ? '☀️ Light Mode' : '🌙 Dark Mode'}
            </button>
            <button
              onClick={async () => {
                await supabase.auth.signOut();
                router.push('/auth/sign-in');
              }}
              className="text-xs text-red-600 dark:text-red-400 hover:underline font-medium"
            >
              Sign out
            </button>
          </div>
        </div>

        <header className="border-b pb-4 border-gray-200 dark:border-gray-800">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
            {worksheetData?.title || 'Worksheet Exercise'}
          </h1>
        </header>

        <section className="bg-gray-50 dark:bg-gray-900/40 p-4 rounded-lg border border-gray-200 dark:border-gray-800">
          <h2 className="font-semibold mb-2 text-gray-800 dark:text-gray-200 text-xs tracking-wide uppercase">Question Specification</h2>
          <p className="whitespace-pre-line text-sm font-mono bg-white dark:bg-gray-900 p-3 rounded border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 leading-relaxed">
            {worksheetData?.question}
          </p>
        </section>

        <section className="border border-gray-200 dark:border-gray-800 rounded-xl p-4 bg-gray-50/30 dark:bg-gray-900/10 space-y-3">
          <div>
            <h2 className="font-semibold text-gray-800 dark:text-gray-200 text-sm">Select Correction Method</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Choose whether you want a strict assignment score assessment or interactive guidance cues.
            </p>
          </div>
          
          <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-gray-800/80 rounded-lg max-w-md">
            <button
              type="button"
              onClick={() => setCorrectionMode('grading')}
              className={`py-2 text-xs font-medium rounded-md transition-all ${
                correctionMode === 'grading'
                  ? 'bg-white dark:bg-gray-700 text-blue-700 dark:text-white shadow-sm font-semibold'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              💯 Full Grading Mode
            </button>
            <button
              type="button"
              onClick={() => setCorrectionMode('hint')}
              className={`py-2 text-xs font-medium rounded-md transition-all ${
                correctionMode === 'hint'
                  ? 'bg-white dark:bg-gray-700 text-blue-700 dark:text-white shadow-sm font-semibold'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              💡 Hint & Guidance Mode
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-semibold text-gray-800 dark:text-gray-200 text-sm">Upload your handwritten solution</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Take a clear photo of your written solution. Make sure all notation is readable.
          </p>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="block w-full text-sm text-gray-700 dark:text-gray-300
              file:mr-3 file:py-2 file:px-4 file:rounded-full
              file:border-0 file:text-sm file:font-semibold
              file:bg-blue-50 dark:file:bg-gray-800 file:text-blue-700 dark:file:text-blue-400 hover:file:bg-blue-100 dark:hover:file:bg-gray-700"
          />

          {previewUrl && (
            <div className="relative max-w-md rounded-md border border-gray-200 dark:border-gray-800 p-1 bg-gray-50 dark:bg-gray-900 mt-2 shadow-sm">
              <img
                src={previewUrl}
                alt="Your solution preview"
                className="rounded max-w-full h-auto dark:opacity-90"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 p-3 rounded border border-red-100 dark:border-red-900/50 font-mono text-xs">
              {errorMsg}
            </p>
          )}

          <button
            onClick={handleSubmit}
            disabled={loading || !selectedFile || !worksheetData}
            className="px-5 py-2 rounded bg-blue-600 dark:bg-blue-500 text-white text-sm font-medium
              hover:bg-blue-700 dark:hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            {loading 
              ? 'AI Evaluation Engine processing...' 
              : correctionMode === 'hint' ? 'Request Professor Hint' : 'Submit for Full Grading'
            }
          </button>
        </section>

        {gradingResult && (
          <section className="border-t pt-6 border-gray-200 dark:border-gray-800 space-y-5 animate-fade-in">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {lastSubmittedMode === 'hint' ? '🔍 AI Tutor Evaluation' : '🎉 Evaluation Metrics'}
            </h2>

            {lastSubmittedMode === 'grading' ? (
              <div>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${
                    gradingResult.passed
                      ? 'bg-green-50 dark:bg-green-950/40 text-green-800 dark:text-green-300 border-green-200 dark:border-green-900/50'
                      : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border-red-200 dark:border-red-900/50'
                  }`}
                >
                  Score: {gradingResult.score}/100 &bull;{' '}
                  {gradingResult.passed ? 'Passed ✓' : 'Not yet passing'}
                </span>
              </div>
            ) : (
              <div>
                <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/50">
                  ⚡ Learning Assist: Hint Mode Active
                </span>
              </div>
            )}

            <div className="border rounded-lg p-4 bg-gray-50/50 dark:bg-gray-900/30 border-gray-200 dark:border-gray-800">
              <h3 className="font-semibold text-sm text-gray-800 dark:text-gray-200 mb-1">Your Solution (as read by AI)</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                This is what the AI understood from your handwriting, formatted as math notation:
              </p>
              <div className="p-3 bg-white dark:bg-gray-900 rounded border border-gray-100 dark:border-gray-800/60 overflow-x-auto text-gray-900 dark:text-white">
                <MathBlock latex={gradingResult.extracted_latex_solution} />
              </div>
            </div>

            {gradingResult.conceptual_errors?.length > 0 && (
              <div className="border border-red-200 dark:border-red-900/50 rounded-lg p-4 bg-red-50/30 dark:bg-red-950/10">
                <h3 className="font-semibold mb-2 text-red-700 dark:text-red-400 text-sm">
                  {lastSubmittedMode === 'hint' ? 'Identified Missteps' : 'Errors Found'}
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-sm text-red-900 dark:text-red-300">
                  {gradingResult.conceptual_errors.map((err: string, idx: number) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border rounded-lg p-4 bg-blue-50/10 border-blue-100 dark:border-blue-900/40 dark:bg-blue-950/10">
              <h3 className="font-semibold mb-2 text-sm text-gray-800 dark:text-gray-200">
                {lastSubmittedMode === 'hint' ? '💡 Guided Next Steps' : 'Pedagogical Feedback'}
              </h3>
              <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                {gradingResult.pedagogical_feedback}
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}