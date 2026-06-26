import { z } from 'zod';

export const GradingResponseSchema = z.object({
  extracted_latex_solution: z.string(),
  score: z.number().int().min(0).max(100),
  passed: z.boolean(),
  conceptual_errors: z.array(z.string()),
  pedagogical_feedback: z.string(),
});

export type GradingResponse = z.infer<typeof GradingResponseSchema>;