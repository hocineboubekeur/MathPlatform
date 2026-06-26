'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getSupabaseBrowserClient } from '../lib/supabaseBrowser';
import { MathBlock } from '@/components/MathBlock'; // Importation de notre moteur de rendu mathématique

// COMPOSANT PARSEUR LATEX : Découpe le texte brut pour isoler et afficher le LaTeX ($ et $$)
function RenderLectureText({ text }: { text: string }) {
  if (!text) return null;

  // Découpage par blocs d'équations centrées ($$)
  const displayParts = text.split(/(\$\$[\s\S]*?\$\$)/g);

  return (
    <div className="space-y-3">
      {displayParts.map((displayPart, dIdx) => {
        if (displayPart.startsWith('$$') && displayPart.endsWith('$$')) {
          const formula = displayPart.slice(2, -2).trim();
          return <MathBlock key={dIdx} latex={formula} inline={false} />;
        }

        // Découpage par expressions mathématiques en ligne ($)
        const inlineParts = displayPart.split(/(\$[\s\S]*?\$)/g);
        return (
          <p key={dIdx} className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 font-sans whitespace-pre-wrap break-words">
            {inlineParts.map((inlinePart, iIdx) => {
              if (inlinePart.startsWith('$') && inlinePart.endsWith('$')) {
                const formula = inlinePart.slice(1, -1).trim();
                return <MathBlock key={iIdx} latex={formula} inline={true} />;
              }
              return <span key={iIdx}>{inlinePart}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
}

export default function HomePage() {
  const supabase = getSupabaseBrowserClient();

  const [user, setUser] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'courses' | 'general' | 'exams' | 'resources'>('dashboard');
  const [selectedCourse, setSelectedCourse] = useState<any | null>(null);
  const [courseSubTab, setCourseSubTab] = useState<'lectures' | 'worksheets' | 'exams'>('lectures');
  const [loading, setLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);

  // Supabase Live Data Stores
  const [dbCourses, setCourses] = useState<any[]>([]);
  const [dbContent, setContent] = useState<any[]>([]);
  const [dbSubmissions, setSubmissions] = useState<any[]>([]);

  const [selectedLecture, setSelectedLecture] = useState<any | null>(null);

  useEffect(() => {
    // Lecture sécurisée des préférences du thème global au démarrage
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      setIsDarkMode(true);
    }

    async function loadPlatformCurriculum() {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) {
          setLoading(false);
          return;
        }
        setUser(authUser);

        const [coursesRes, contentRes, submissionsRes] = await Promise.all([
          supabase.from('courses').select('*'),
          supabase.from('content').select('*').order('id', { ascending: true }),
          supabase.from('submissions').select('*').eq('user_id', authUser.id)
        ]);

        if (coursesRes.data) setCourses(coursesRes.data);
        if (contentRes.data) setContent(contentRes.data);
        if (submissionsRes.data) setSubmissions(submissionsRes.data);

      } catch (err) {
        console.error('Error synchronizing database metrics:', err);
      } finally {
        setLoading(false);
      }
    }
    loadPlatformCurriculum();
  }, []);

  // Injection dynamique de la classe globale dark au niveau de la racine html
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const toggleTheme = () => {
    if (isDarkMode) {
      localStorage.setItem('theme', 'light');
      setIsDarkMode(false);
    } else {
      localStorage.setItem('theme', 'dark');
      setIsDarkMode(true);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = '/auth/sign-in';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 transition-colors duration-200">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    window.location.href = '/auth/sign-in';
    return null;
  }

  // TRI ALPHABÉTIQUE GLOBAL DES ENTRÉES POUR UNE LECTURE FLUIDE
  const globalExercisesList = dbContent
    .filter(item => item.type === 'general_exercise')
    .sort((a, b) => (a.title || '').localeCompare(b.title || ''));

  const globalExamsList = dbContent
    .filter(item => item.type === 'exam' && !item.course_id)
    .sort((a, b) => (a.title || '').localeCompare(b.title || ''));

  const externalResourcesList = dbContent
    .filter(item => item.type === 'external_resource')
    .sort((a, b) => (a.title || '').localeCompare(b.title || ''));

  const courseLecturesList = dbContent.filter(item => item.course_id === selectedCourse?.id && item.type === 'lecture');
  
  const courseWorksheetsList = dbContent
    .filter(item => item.course_id === selectedCourse?.id && item.type === 'worksheet')
    .sort((a, b) => (a.title || '').localeCompare(b.title || ''));

  const courseExamsList = dbContent
    .filter(item => item.course_id === selectedCourse?.id && item.type === 'exam')
    .sort((a, b) => (a.title || '').localeCompare(b.title || ''));

  const sortedCourses = [...dbCourses].sort((a, b) => (a.title || a.name || '').localeCompare(b.title || b.name || ''));

  // REGROUPEMENT DYNAMIQUE PAR CHAPITRE (Détecte 'Ch.1', 'Ch.2', 'Ch.3' depuis les titres injectés)
  const groupedLectures: { [key: string]: any[] } = {};
  courseLecturesList.forEach(lecture => {
    const match = lecture.title.match(/^(Ch\.\s*\d+|Chapitre\s*\d+|Chapter\s*\d+)/i);
   //  New Code (TypeScript approved)
const chapterKey = match ? match[1].replace(/^\w/, (c: string) => c.toUpperCase()) : 'General Modules';
    if (!groupedLectures[chapterKey]) {
      groupedLectures[chapterKey] = [];
    }
    groupedLectures[chapterKey].push(lecture);
  });

  // Tri alphabétique des chapitres et des leçons internes
  const sortedChapterKeys = Object.keys(groupedLectures).sort((a, b) => a.localeCompare(b));
  sortedChapterKeys.forEach(key => {
    groupedLectures[key].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  });

  const totalCompleted = dbSubmissions.length;
  const averageScore = totalCompleted > 0 
    ? Math.round(dbSubmissions.reduce((acc, curr) => acc + (curr.score || 0), 0) / totalCompleted) 
    : 0;

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col md:flex-row text-slate-900 dark:text-slate-100 antialiased transition-colors duration-200">
        
        {/* SIDEBAR CONTAINER */}
        <aside className="w-full md:w-64 bg-white dark:bg-slate-900 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 md:fixed md:h-full z-10 transition-colors">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center space-x-2.5">
            <span className="text-xl font-black text-blue-600 bg-blue-50 dark:bg-blue-950/40 w-8 h-8 rounded-lg flex items-center justify-center font-mono">∫</span>
            <span className="font-bold text-slate-800 dark:text-slate-200 text-sm tracking-wider uppercase">University Hub</span>
          </div>
          
          <nav className="p-4 flex-1 space-y-1">
            <span className="block px-3 py-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Workspace Sections</span>
            
            <button 
              type="button"
              onClick={() => { setActiveTab('dashboard'); setSelectedCourse(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${activeTab === 'dashboard' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
            >
              <span>📊</span> <span>Dashboard Home</span>
            </button>
            
            <button 
              type="button"
              onClick={() => { setActiveTab('courses'); setSelectedCourse(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${activeTab === 'courses' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
            >
              <span>📚</span> <span>Course Syllabus ({dbCourses.length})</span>
            </button>
            
            <button 
              type="button"
              onClick={() => { setActiveTab('general'); setSelectedCourse(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${activeTab === 'general' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
            >
              <span>🎯</span> <span>General Practice Hub ({globalExercisesList.length})</span>
            </button>

            <button 
              type="button"
              onClick={() => { setActiveTab('exams'); setSelectedCourse(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${activeTab === 'exams' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
            >
              <span>📋</span> <span>Global Mock Exams ({globalExamsList.length})</span>
            </button>
            
            <button 
              type="button"
              onClick={() => { setActiveTab('resources'); setSelectedCourse(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${activeTab === 'resources' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
            >
              <span>🌐</span> <span>External Resources ({externalResourcesList.length})</span>
            </button>
          </nav>

          <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 mt-auto space-y-3/5">
            <button 
              type="button" 
              onClick={toggleTheme} 
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer shadow-2xs transition-colors"
            >
              <span>{isDarkMode ? '🌙 Dark Mode' : '☀️ Light Mode'}</span>
              <span className="text-blue-600 dark:text-blue-400 text-[10px] font-black tracking-widest uppercase">Flip</span>
            </button>
            <div className="px-3 py-0.5 truncate">
              <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Session Token</p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 font-mono mt-0.5 truncate">{user.email}</p>
            </div>
            <button type="button" onClick={handleSignOut} className="w-full text-left px-3 py-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer">🚪 Exit Session</button>
          </div>
        </aside>

        {/* CORE CONTENT STAGE */}
        <main className="flex-1 md:pl-64 w-full min-w-0">
          <div className="p-6 lg:p-10 max-w-4xl mx-auto space-y-6">
            
            <header className="pb-4 border-b border-slate-200 dark:border-slate-800">
              <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight capitalize">
                {selectedCourse ? `Course / ${selectedCourse.title || selectedCourse.name}` : `${activeTab.replace('_', ' ')} Portal`}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Polymorphic content system streaming straight out of live database structures.</p>
            </header>

            {activeTab === 'dashboard' && (
              <div className="space-y-6 animate-fade-in">
                <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs transition-colors">
                    <div className="text-slate-400 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider">Courses Tracked</div>
                    <p className="text-2xl font-black mt-0.5 text-slate-900 dark:text-white">{dbCourses.length}</p>
                  </div>
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs transition-colors">
                    <div className="text-slate-400 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider">Completed Reviews</div>
                    <p className="text-2xl font-black mt-0.5 text-slate-900 dark:text-white">{totalCompleted}</p>
                  </div>
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs transition-colors">
                    <div className="text-slate-400 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider">Aggregate Mean Score</div>
                    <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-0.5">{averageScore > 0 ? `${averageScore}%` : '--'}</p>
                  </div>
                </section>
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-2 transition-colors">
                  <h2 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">System Guide</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-sans">Select tabs from the control tree to fetch and display university documentation seamlessly.</p>
                </div>
              </div>
            )}

            {activeTab === 'courses' && !selectedCourse && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-in">
                {sortedCourses.map((course) => (
                  <div key={course.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col shadow-2xs transition-colors">
                    <div className="p-4 bg-slate-950 dark:bg-slate-800 text-white border-b border-slate-950 dark:border-slate-700">
                      <h3 className="font-bold text-sm tracking-tight leading-snug">{course.title || course.name}</h3>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">{course.description || 'No descriptive overview written inside the row properties for this course subject.'}</p>
                      <button 
                        type="button"
                        onClick={() => { setSelectedCourse(course); setCourseSubTab('lectures'); }}
                        className="text-left text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer w-max"
                      >
                        Enter Course Materials &rarr;
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'courses' && selectedCourse && (
              <div className="space-y-6 animate-fade-in">
                <button type="button" onClick={() => setSelectedCourse(null)} className="text-xs font-bold text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center space-x-1 cursor-pointer">&larr; Return to Courses Syllabus</button>
                
                <div className="flex border-b border-slate-200 dark:border-slate-800 text-xs font-bold space-x-4">
                  <button type="button" onClick={() => setCourseSubTab('lectures')} className={`pb-2.5 transition-all relative cursor-pointer ${courseSubTab === 'lectures' ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>Lecture Notes ({courseLecturesList.length})</button>
                  <button type="button" onClick={() => setCourseSubTab('worksheets')} className={`pb-2.5 transition-all relative cursor-pointer ${courseSubTab === 'worksheets' ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>Problem Worksheets ({courseWorksheetsList.length})</button>
                  <button type="button" onClick={() => setCourseSubTab('exams')} className={`pb-2.5 transition-all relative cursor-pointer ${courseSubTab === 'exams' ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>Course Exams ({courseExamsList.length})</button>
                </div>

                {/* MODIFIÉ : Affichage fragmenté par chapitre avec titre en gras */}
                {courseSubTab === 'lectures' && (
                  <div className="space-y-6">
                    {sortedChapterKeys.map((chapterName) => (
                      <div key={chapterName} className="space-y-2">
                        <h3 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">
                          {chapterName}
                        </h3>
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs divide-y divide-slate-100 dark:divide-slate-800 transition-colors">
                          {groupedLectures[chapterName].map(lecture => (
                            <div key={lecture.id} className="py-3 flex justify-between items-center gap-4 first:pt-0 last:pb-0">
                              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">📖 {lecture.title}</p>
                              <button type="button" onClick={() => setSelectedLecture(lecture)} className="px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-bold rounded-lg cursor-pointer transition-all shrink-0">Launch Reading Desk</button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                    {sortedChapterKeys.length === 0 && (
                      <p className="text-sm italic text-slate-400 text-center py-4 bg-white dark:bg-slate-900 rounded-2xl border">Aucun module de cours rédigé.</p>
                    )}
                  </div>
                )}

                {courseSubTab === 'worksheets' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs transition-colors">
                    <table className="w-full text-left border-collapse text-xs">
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {courseWorksheetsList.map(sheet => {
                          const graded = dbSubmissions.find(s => String(s.content_id) === String(sheet.id));
                          return (
                            <tr key={sheet.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/20 transition-colors">
                              <td className="p-3.5 font-bold text-slate-800 dark:text-slate-200 max-w-xs truncate">📄 {sheet.title || sheet.name}</td>
                              <td className="p-3.5 text-right whitespace-nowrap">
                                {graded ? (
                                  <div className="inline-flex items-center space-x-2.5">
                                    <span className={`px-2 py-0.5 rounded font-bold text-[10px] border ${graded.passed ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900/50' : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/50'}`}>Score: {graded.score}/100</span>
                                    <Link href={`/worksheet/${sheet.id}`} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-semibold underline">Retake</Link>
                                  </div>
                                ) : (
                                  <Link href={`/worksheet/${sheet.id}`} className="inline-flex items-center px-3 py-1.5 rounded-lg bg-blue-600 dark:bg-blue-500 text-white font-bold hover:bg-blue-700 dark:hover:bg-blue-600 transition-colors shadow-2xs">Begin Worksheet &rarr;</Link>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {courseWorksheetsList.length === 0 && (
                          <tr><td className="p-4 text-center text-slate-400 italic">Aucune fiche de travail assignée.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {courseSubTab === 'exams' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs divide-y divide-slate-100 dark:divide-slate-800 transition-colors+">
                    {courseExamsList.map(exam => (
                      <div key={exam.id} className="py-3 flex justify-between items-center gap-4 first:pt-0 last:pb-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">🎓 Course Midterm: {exam.title || exam.name}</p>
                        <Link href={`/worksheet/${exam.id}`} className="px-3 py-1 bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 text-[11px] font-bold rounded-lg tracking-wide whitespace-nowrap transition-all">Start Exam &rarr;</Link>
                      </div>
                    ))}
                    {courseExamsList.length === 0 && (
                      <p className="text-center text-slate-400 italic py-2">Aucun examen planifié.</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'general' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs divide-y divide-slate-100 dark:divide-slate-800 animate-fade-in transition-colors">
                {globalExercisesList.map((exerciseItem) => {
                  const graded = dbSubmissions.find(s => String(s.content_id) === String(exerciseItem.id));
                  return (
                    <div key={exerciseItem.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/40 dark:hover:bg-slate-800/20 transition-colors">
                      <div className="min-w-0">
                        <h3 className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate">🎯 {exerciseItem.title || exerciseItem.name}</h3>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">{exerciseItem.description || 'Global practice challenge set.'}</p>
                      </div>
                      <div className="flex items-center space-x-3 shrink-0 sm:self-center">
                        {graded && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-green-50 text-green-700 border border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900/50">Score: {graded.score}</span>}
                        <Link href={`/worksheet/${exerciseItem.id}`} className="px-3 py-1.5 rounded-xl bg-blue-600 dark:bg-blue-500 text-white text-xs font-bold hover:bg-blue-700 dark:hover:bg-blue-600 transition-colors text-center shrink-0">Attempt Problem</Link>
                      </div>
                    </div>
                  );
                })}
                {globalExercisesList.length === 0 && (
                  <p className="p-4 text-center text-slate-400 italic">Aucun exercice global disponible.</p>
                )}
              </div>
            )}

          {activeTab === 'exams' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs divide-y divide-slate-100 dark:divide-slate-800 animate-fade-in transition-colors">
              {globalExamsList.map((exam) => (
                <div key={exam.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/40 dark:hover:bg-slate-800/20 transition-colors">
                  <div className="min-w-0">
                    <h3 className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate">🔏 Global Test: {exam.title || exam.name}</h3>
                  </div>
                  <Link href={`/worksheet/${exam.id}`} className="px-3 py-1.5 rounded-xl bg-indigo-600 dark:bg-indigo-500 text-white font-bold text-xs transition-colors text-center shrink-0">Enter Testing Room</Link>
                </div>
              ))}
              {globalExamsList.length === 0 && (
                <p className="p-4 text-center text-slate-400 italic">Aucun examen blanc global planifié.</p>
              )}
            </div>
          )}

            {activeTab === 'resources' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs divide-y divide-slate-100 dark:divide-slate-800 animate-fade-in transition-colors">
                {externalResourcesList.map((resource) => (
                  <div key={resource.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/40 dark:hover:bg-slate-800/20 transition-colors">
                    <div className="min-w-0">
                      <h3 className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate">🌐 Reference: {resource.title || resource.name}</h3>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 line-clamp-1">{resource.question || resource.description || 'Hyperlink reference blueprint.'}</p>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setSelectedLecture(resource)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-xs transition-colors text-center shrink-0 cursor-pointer text-slate-700 dark:text-slate-300"
                    >
                      Read Resource Text
                    </button>
                  </div>
                ))}
                {externalResourcesList.length === 0 && (
                  <p className="p-4 text-center text-slate-400 italic">Aucune ressource externe répertoriée.</p>
                )}
              </div>
            )}

          </div>
        </main>

        {/* FLOATING TEXT READER SLIDE PANE - MODIFIÉ : Intègre le sous-composant de rendu LaTeX adaptatif */}
        {selectedLecture && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-end z-50 animate-fade-in">
            <div className="bg-white dark:bg-slate-900 w-full max-w-xl h-full shadow-2xl flex flex-col p-6 space-y-4 overflow-y-auto border-l border-slate-200 dark:border-slate-800 transition-colors">
              <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800 shrink-0">
                <div className="min-w-0 flex-1 pr-4">
                  <h3 className="font-black text-slate-900 dark:text-white text-sm truncate">{selectedLecture.title || selectedLecture.name}</h3>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 tracking-wider font-mono uppercase mt-0.5">Reading Content Asset</p>
                </div>
                <button type="button" onClick={() => setSelectedLecture(null)} className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-lg text-xs cursor-pointer shrink-0">Close &times;</button>
              </div>
              <div className="flex-1 bg-slate-50/40 dark:bg-slate-950/40 p-5 rounded-xl border border-slate-100 dark:border-slate-800 overflow-y-auto">
                {/* FIXED: Passed raw descriptions directly into the custom high-contrast LaTeX compilation element */}
                <RenderLectureDescription text={selectedLecture.description || selectedLecture.question || ''} />
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

/**
 * Micro-component helpers to parse text nodes chronologically and isolate standalone math equations
 * from regular prose to completely avoid LaTeX blocks crash parameters.
 */
function RenderLectureDescription({ text }: { text: string }) {
  if (!text) return <p className="text-xs text-slate-400 italic">Aucun descriptif de cours rédigé.</p>;

  // Split by display equations block boundaries ($$)
  const blocks = text.split(/(\$\$[\s\S]*?\$\$)/g);

  return (
    <div className="space-y-4">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('$$') && block.endsWith('$$')) {
          const rawMath = block.slice(2, -2).trim();
          return <MathBlock key={bIdx} latex={rawMath} inline={false} />;
        }

        // Split by standard inline equation markers ($)
        const inlineSegments = block.split(/(\$[\s\S]*?\$)/g);
        return (
          <p key={bIdx} className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 font-sans whitespace-pre-wrap break-words">
            {inlineSegments.map((segment, sIdx) => {
              if (segment.startsWith('$') && segment.endsWith('$')) {
                const rawInlineMath = segment.slice(1, -1).trim();
                return <MathBlock key={sIdx} latex={rawInlineMath} inline={true} />;
              }
              return <span key={sIdx}>{segment}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
}