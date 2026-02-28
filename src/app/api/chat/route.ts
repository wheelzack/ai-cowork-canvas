import { openai, createOpenAI } from '@ai-sdk/openai';
import { groq } from '@ai-sdk/groq';
import { streamText } from 'ai';
import { SYSTEM_PROMPT } from '@/lib/constants';

// Enable Edge Runtime for Vercel
export const runtime = 'edge';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

const openrouter = createOpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY,
});

export async function POST(req: Request) {
  const { messages, isAgriTechMode } = await req.json();

  const useOpenRouter = !!process.env.OPENROUTER_API_KEY;
  const useGroq = !!process.env.GROQ_API_KEY;

  let model;
  if (useOpenRouter) {
    model = openrouter('liquid/lfm-2.5-1.2b-thinking:free');
  } else if (useGroq) {
    model = groq('llama3-70b-8192');
  } else {
    model = openai('gpt-4o');
  }

  const agriPrompt = "As an Urban Kisan Agri-Tech assistant, focus explicitly on plant tracking, crop yield visualizations, farming analytics, and modern IoT dashboards. Incorporate green accents and leaf motifs naturally into the Tailwind design.";
  const finalPrompt = isAgriTechMode ? `${SYSTEM_PROMPT}\n\n${agriPrompt}` : SYSTEM_PROMPT;

  const result = await streamText({
    model,
    system: finalPrompt,
    messages,
  });

  return result.toDataStreamResponse();
}
