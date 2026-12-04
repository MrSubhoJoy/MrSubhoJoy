/**
 * Quick test for a local FreeLLMAPI gateway.
 *
 * Usage:
 *   npm install openai
 *   FREELLMAPI_API_KEY="freellmapi-your-unified-key" node examples/test_api.js
 */

import OpenAI from "openai";

const baseURL = process.env.FREELLMAPI_URL || "http://localhost:3001/v1";
const apiKey = process.env.FREELLMAPI_API_KEY || "freellmapi-your-unified-key";

const client = new OpenAI({ baseURL, apiKey });

console.log(`Testing gateway at ${baseURL} ...`);

try {
  const response = await client.chat.completions.create({
    model: "auto", // let the router pick; or "auto:fast", "auto:smart", a model id
    messages: [{ role: "user", content: "Say hello in one short sentence." }],
  });

  console.log("Reply:", response.choices[0].message.content);
  console.log("Routed via:", response.headers.get("x-routed-via"));
  console.log("OK");
} catch (err) {
  console.error("FAILED:", err.message);
  console.error("Is FreeLLMAPI running? See docs/setup.md");
  process.exit(1);
}
