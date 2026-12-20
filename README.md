# MathPlatform

Interactive web environment for **handwritten mathematical proof evaluation**, lecture math rendering, and worksheet practice — powered by **Google Gemini**, **Next.js 16**, **KaTeX**, and **Supabase**.

**Live Demo:** [math-platform-eight.vercel.app](https://math-platform-eight.vercel.app)

## Features

- **Handwritten Proof Evaluation (`/api/grade`)** — Evaluates student mathematical proofs using Google Gemini (`@google/genai`) with structured validation via Zod.
- **Native LaTeX / KaTeX Rendering** — Parses inline (`$...$`) and display (`$$...$$`) equations across lectures, worksheets, and exam review views.
- **Structured Study Hub** — Dashboard organized across courses, worksheets, exams, and general resources with Supabase authentication.

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Math Typesetting:** KaTeX (`katex`, `@matejmazur/react-katex`)
- **AI & Validation:** Google Gemini (`@google/genai`), Zod
- **Backend & Auth:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`)
- **Styling:** Tailwind CSS 4

## Local Setup

```bash
npm install
npm run dev
```

Configure your Supabase and Gemini API keys in `.env.local`, then open [http://localhost:3000](http://localhost:3000).
