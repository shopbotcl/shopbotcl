import Groq from 'groq-sdk';

const client = new Groq({ apiKey: process.env.GROQ_API_KEY });

/**
 * Call Groq LLaMA 3.1 70B — extremely fast (~300ms).
 * Used for simple/quick queries and as fallback for GPT-4o.
 */
export async function callGroqLlama(systemPrompt, messages) {
  const response = await client.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages,
    ],
    max_tokens: 1024,
    temperature: 0.7,
  });

  return response.choices[0].message.content;
}

/**
 * Stream Groq LLaMA 3.1 70B
 */
export async function streamGroqLlama(systemPrompt, messages, res) {
  const stream = await client.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages,
    ],
    max_tokens: 1024,
    temperature: 0.7,
    stream: true,
  });

  let fullText = '';
  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content || '';
    if (content) {
      fullText += content;
      res.write('data: ' + JSON.stringify({ type: 'chunk', content }) + '\n\n');
    }
  }
  return fullText;
}
