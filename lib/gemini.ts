import { GoogleGenAI } from '@google/genai';

const USER_AGENT_HEADERS = {
  'User-Agent': 'aistudio-build',
};

/**
 * Standard Gemini client for text reasoning and script paraphrasing.
 */
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: USER_AGENT_HEADERS,
  },
});

/**
 * Dedicated v1beta Gemini client required for Gemini 3.8 TTS and audio models.
 */
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: USER_AGENT_HEADERS,
  },
});

/**
 * Dedicated v1beta Gemini client with 300s timeout required for Lyria music models.
 */
export const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 300_000,
    headers: USER_AGENT_HEADERS,
  },
});

