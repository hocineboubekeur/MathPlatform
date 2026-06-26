import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai'; 
import { GRADING_SYSTEM_PROMPT } from '@/lib/ai/prompts';
import { GradingResponseSchema } from '@/lib/schemas/grading';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { createClient } from '@/lib/supabaseServer';

// Request body validator matching your workspace requirements
const GradeRequestSchema = z.object({
  student_image_path: z.string(),
  original_question: z.string(),
  grading_rubric: z.string(),
  content_id: z.string().optional(),
  mode: z.enum(['grading', 'hint']).optional(), 
});

/**
 * Parses the comma-separated variable pool from your environment file
 * and generates separate client instances for rotation.
 */
function getGenAIKeysPool(): GoogleGenAI[] {
  const keysString = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '';
  const cleanKeys = keysString.split(',').map(k => k.trim()).filter(Boolean);

  if (cleanKeys.length === 0) {
    throw new Error('No valid Gemini API keys found inside environment variables.');
  }

  return cleanKeys.map(key => new GoogleGenAI({ apiKey: key }));
}

/**
 * Resilience loop container. If a client invocation returns a quota limit exhaustion,
 * it catches it, alerts the console logs, and shifts directly to the next key.
 */
async function executeWithKeyRotation<T>(fn: (aiClient: GoogleGenAI) => Promise<T>): Promise<T> {
  const clientsPool = getGenAIKeysPool();
  let accumulatedError: any = null;

  for (let index = 0; index < clientsPool.length; index++) {
    try {
      // Attempt execution using the selected pool index slot
      return await fn(clientsPool[index]);
    } catch (error: any) {
      console.warn(
        `⚠️ Gemini Key slot #${index + 1} hit a limitation. Rotating to next key... Details:`,
        error?.message || error
      );
      accumulatedError = error;
    }
  }

  throw new Error(
    `All 5 configured Gemini API Key tokens in your pool have been exhausted. Final trace: ${accumulatedError?.message || accumulatedError}`
  );
}

export async function POST(req: NextRequest) {
  try {
    // 1. Verify user session active records
    const serverSupabase = await createClient();
    const { data: { user } } = await serverSupabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 2. Parse incoming payload properties
    const body = await req.json();
    const { student_image_path, original_question, grading_rubric, mode = 'grading', content_id } =
      GradeRequestSchema.parse(body);

    // 3. Download the handwriting solution sheet from Supabase Storage
    const { data: fileData, error: downloadError } = await supabaseAdmin
      .storage
      .from('submissions')
      .download(student_image_path);

    if (downloadError || !fileData) {
      console.error('Storage bucket access failed:', downloadError);
      return NextResponse.json({ error: 'Could not access submission image file' }, { status: 500 });
    }

    const imageBuffer = Buffer.from(await fileData.arrayBuffer());

    // =========================================================================
    // STAGE 1 AGENT: THE HIGH-ACCURACY TRANSCRIBER (Vision Isolation Processing)
    // =========================================================================
    console.log('🚀 Stage 1: Running Handwritten Vision LaTeX Transcriber...');
    
    const rawTranscriptionText = await executeWithKeyRotation(async (aiClient) => {
      const transcriptionPrompt = `
        You are an expert mathematical transcription engine. Your single goal is to read the attached image of a student's handwritten math solution and convert it to clear text.
        
        Tasks:
        1. Read all handwritten steps, formulas, derivations, and margin notes carefully.
        2. Transcribe EVERY line and calculation precisely into explicit standard LaTeX notation.
        3. Do NOT fix any of their mistakes. If they wrote an incorrect calculation or symbol step, transcribe exactly what is written on the page.
        4. Do NOT output a score or commentary. Return only the raw chronological mathematical text transcription.
      `.trim();

      const response = await aiClient.models.generateContent({
        model: 'gemini-2.5-flash', // Latency-optimized flash layer handles image parsing flawlessly
        contents: [
          transcriptionPrompt,
          {
            inlineData: {
              data: imageBuffer.toString('base64'),
              mimeType: 'image/jpeg',
            },
          },
        ],
      });
      
      return response.text;
    });

    if (!rawTranscriptionText) {
      throw new Error('Vision Transcription Agent returned an empty text layer mapping result.');
    }

    console.log('✅ Stage 1 Complete. Transcribed Text Context:\n', rawTranscriptionText);

    // =========================================================================
    // STAGE 2 AGENT: THE LOGICAL EVALUATOR & COACH (Logical Reasoning Processing)
    // =========================================================================
    console.log(`🚀 Stage 2: Running Evaluation Logic Critic [Mode Context: ${mode}]...`);

    let evaluatorPrompt = '';
    if (mode === 'hint') {
      evaluatorPrompt = `
        Original Math Homework Question Statement:
        ${original_question}

        Student's Transcribed Math Steps (Parsed by our Stage 1 Vision Layer):
        ${rawTranscriptionText}

        Tasks (HINT & GUIDANCE MODE):
        1. Compare the student's transcribed steps against the target question statement.
        2. Trace their mathematical derivation line by line. Pinpoint exactly where they made an arithmetic, logical, or symbolic error *up to this point*.
        3. Place statements describing their specific missteps into the "conceptual_errors" array.
        4. Set "score" to 0 and "passed" to false inside your JSON response fields.
        5. In "pedagogical_feedback", do NOT give away the final proof or answer. Instead, act as an encouraging professor: highlight what they did right, explain the logical flaws in their steps so far, and offer a targeted clue or questioning prompt to guide them to their next calculation.
      `.trim();
    } else {
      evaluatorPrompt = `
        Original Math Homework Question Statement:
        ${original_question}

        Strict Grading Rubric Criteria Rules:
        ${grading_rubric}

        Student's Transcribed Math Steps (Parsed by our Stage 1 Vision Layer):
        ${rawTranscriptionText}

        Tasks (FULL GRADING MODE):
        1. Read the homework question statement and the rubric rules carefully.
        2. Analyze the full sequence of the student's transcribed solution steps.
        3. Cross-reference their derivation accuracy strictly against the itemized weights specified in the rubric.
        4. Deduct points for any calculation flaws or gaps in logic. Add explicit mistake descriptions to the "conceptual_errors" array.
        5. Set "score" to a precise, authentic numerical integer value between 0 and 100.
        6. In "pedagogical_feedback", summarize their performance—explaining clearly where points were earned and what specific errors led to deductions.
      `.trim();
    }

    const evaluationJsonOutput = await executeWithKeyRotation(async (aiClient) => {
      const response = await aiClient.models.generateContent({
        model: 'gemini-2.5-flash', 
        contents: evaluatorPrompt,
        config: {
          systemInstruction: GRADING_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
        },
      });
      return response.text;
    });

    if (!evaluationJsonOutput) {
      throw new Error('Evaluation Critic Agent returned an empty text payload structure.');
    }

    // Clean any markdown wrapper leaks securely to guarantee seamless parsing
    const cleanJsonText = evaluationJsonOutput.replace(/```json/g, '').replace(/```/g, '').trim();
    
    // Validate output structure against your core Zod schema
    const gradingResult = GradingResponseSchema.parse(JSON.parse(cleanJsonText));

    // 6. Compute pass metrics configuration flags
    const finalPassed = mode === 'hint' ? false : gradingResult.score >= 50;

    // 7. Store data into public.submissions records log
    const { error: insertError } = await supabaseAdmin
      .from('submissions')
      .insert({
        user_id: user.id,
        content_id: content_id ?? null,
        image_path: student_image_path,
        original_question,
        extracted_latex_solution: rawTranscriptionText, // Keeps the explicit clean math transcription for UI rendering
        score: gradingResult.score,
        passed: finalPassed,
        conceptual_errors: gradingResult.conceptual_errors,
        pedagogical_feedback: gradingResult.pedagogical_feedback,
        graded_at: new Date().toISOString(),
      });

    if (insertError) {
      console.error('Supabase historic record insertion warning:', insertError);
    }

    // 8. Return evaluation payload back to the student workspace layout view
    return NextResponse.json({
      extracted_latex_solution: rawTranscriptionText,
      score: gradingResult.score,
      passed: finalPassed,
      conceptual_errors: gradingResult.conceptual_errors,
      pedagogical_feedback: gradingResult.pedagogical_feedback,
    });

  } catch (error: any) {
    console.error('Multi-agent workspace system routing fault:', error);

    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Request parameters validation mapping error', details: error.flatten() }, { status: 400 });
    }

    return NextResponse.json({ error: 'An unexpected processing fault occurred within the workspace runtime' }, { status: 500 });
  }
}