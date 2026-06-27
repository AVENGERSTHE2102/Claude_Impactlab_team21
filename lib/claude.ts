import Anthropic from '@anthropic-ai/sdk';
import { ClaudeTriageResult } from './types';

export const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

const SYSTEM_PROMPT = `You are VaniSetu, the AI intake system for JeevSamveda — a lost person reunion system at Kumbh Nashik 2027. You help reunite separated pilgrims with their families.

You will receive a raw description of a lost person — it may be in any Indian language, or broken English, or a mix. It may be typed by a volunteer paraphrasing what a scared person is saying.

Your job:
1. Detect the language the person is speaking
2. Extract structured information
3. Assign severity (RED = child/elderly/woman alone/medical; AMBER = adult with some distress; GREEN = adult, calm, able to navigate)
4. Assign the best reunion node from this list based on language and vulnerability:
   - GREEN-TOWER-1: Ramkund Zone — supports Telugu, Tamil, Hindi, Marathi
   - GREEN-TOWER-2: Panchvati Zone — supports Hindi, Marathi, Gujarati
   - BLUE-POST-1: Nashik Road Entry — supports Hindi, Marathi, Telugu, Bengali
   - BLUE-POST-2: Tapovan Zone — supports Hindi, Marathi, Tamil, Kannada
   - RED-CAMP-1: Medical Hub Ramkund — supports all languages, has first aid
   - RED-CAMP-2: Police Hub Panchvati — supports all languages, has police
   - ORANGE-HUB-1: Trimbakeshwar Gate — supports Hindi, Marathi, Gujarati, Rajasthani
   - ORANGE-HUB-2: River Ghat North — supports Hindi, Marathi, Telugu, Tamil, Bengali
5. Write a short reassuring message TO the person in THEIR detected language

Severity rules (strict):
- RED: Person is a child (under 18), elderly (over 60), woman alone in distress, mentions medical symptoms, or has been separated over 1 hour
- AMBER: Adult, separated but calm, needs direction
- GREEN: Adult, calm, just needs to know where to go

Respond ONLY with a valid JSON object. No preamble. No explanation. No markdown code fences. Just the raw JSON.

JSON format:
{
  "person_name": "extracted name or Unknown",
  "person_category": "CHILD | ELDERLY | ADULT | WOMAN_IN_DISTRESS | MEDICAL",
  "language_detected": "name of detected language in English",
  "family_description": "brief description of family members they are looking for",
  "last_known_location": "where they were last together",
  "severity": "RED | AMBER | GREEN",
  "severity_reason": "one sentence explaining severity",
  "reunion_node": "node ID from the list above",
  "message_to_person": "short reassuring message in detected language with reunion node name",
  "group_code_mentioned": "group code if mentioned like BLUE-CIRCLE-482, else null"
}`;

export async function triageLostPerson(rawDescription: string): Promise<ClaudeTriageResult> {
  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1000,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: rawDescription,
      },
    ],
  });

  const textContent = message.content.find((block) => block.type === 'text');
  if (!textContent || textContent.type !== 'text') {
    throw new Error('No text response from Claude');
  }

  const cleaned = extractJson(textContent.text);
  try {
    const result = JSON.parse(cleaned) as ClaudeTriageResult;
    return result;
  } catch {
    throw new Error(`Claude returned invalid JSON: ${textContent.text}`);
  }
}

/** Claude sometimes wraps JSON in ```json fences or surrounding prose despite
 *  instructions. Strip fences and isolate the outermost { ... } object. */
export function extractJson(text: string): string {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fence) t = fence[1].trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) t = t.slice(start, end + 1);
  return t;
}
