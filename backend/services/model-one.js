import OpenAI from 'openai';

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Call GPT-4o with a full conversation history + system prompt.
 * Used for complex queries that need deep reasoning.
 */
export async function callGPT4o(systemPrompt, messages) {
  const response = await client.chat.completions.create({
    model: 'gpt-4o',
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
 * Stream GPT-4o with a full conversation history + system prompt.
 */
export async function streamGPT4o(systemPrompt, messages, res, tools = null, handleToolCall = null) {
  const options = {
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages,
    ],
    max_tokens: 1024,
    temperature: 0.7,
    stream: true,
  };

  if (tools && tools.length > 0) {
    options.tools = tools;
  }

  const stream = await client.chat.completions.create(options);

  let fullText = '';
  let toolCalls = {};

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta;
    
    if (delta?.content) {
      fullText += delta.content;
      res.write('data: ' + JSON.stringify({ type: 'chunk', content: delta.content }) + '\n\n');
    }

    if (delta?.tool_calls) {
      for (const tc of delta.tool_calls) {
        if (!toolCalls[tc.index]) {
          toolCalls[tc.index] = { id: tc.id, type: 'function', function: { name: '', arguments: '' } };
        }
        if (tc.id) toolCalls[tc.index].id = tc.id;
        if (tc.function?.name) toolCalls[tc.index].function.name += tc.function.name;
        if (tc.function?.arguments) toolCalls[tc.index].function.arguments += tc.function.arguments;
      }
    }
  }

  const toolCallArray = Object.values(toolCalls);
  
  if (toolCallArray.length > 0 && handleToolCall) {
    // Add assistant message with tool_calls
    const newMessages = [...messages, { role: 'assistant', content: fullText || null, tool_calls: toolCallArray }];
    
    for (const tc of toolCallArray) {
      try {
        const args = JSON.parse(tc.function.arguments);
        const result = await handleToolCall(tc.function.name, args);
        newMessages.push({ role: 'tool', tool_call_id: tc.id, name: tc.function.name, content: String(result) });
      } catch (err) {
        console.error("Tool execution error:", err);
        newMessages.push({ role: 'tool', tool_call_id: tc.id, name: tc.function.name, content: "Error executing tool" });
      }
    }

    // Recurse to get the final response
    const followUpText = await streamGPT4o(systemPrompt, newMessages, res, tools, handleToolCall);
    return fullText + followUpText;
  }

  return fullText;
}
