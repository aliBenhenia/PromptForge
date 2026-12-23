// Sends tool prompts to an AI model and returns plain text.
// First choice: Vercel AI Gateway. On Vercel it signs in with the deployment's own OIDC token,
// so no key has to be created or stored. OpenRouter is used too when OPENROUTER_API_KEY is set.
const { AsyncLocalStorage } = require('node:async_hooks');

const requestContext = new AsyncLocalStorage();
const API_URL = process.env.OPENROUTER_URL || 'https://openrouter.ai/api/v1/chat/completions';
const GATEWAY_URL = process.env.AI_GATEWAY_URL || 'https://ai-gateway.vercel.sh/v1/chat/completions';
const GATEWAY_MODELS = (process.env.AI_GATEWAY_MODELS || 'google/gemini-2.5-flash-lite,google/gemini-3.1-flash-lite')
  .split(',').map((m) => m.trim()).filter(Boolean);
const gatewayToken = () =>
  (process.env.AI_GATEWAY_API_KEY || requestContext.getStore()?.oidcToken || process.env.VERCEL_OIDC_TOKEN || '').trim();
const SITE_URL = process.env.SITE_URL || 'https://prompt-forge-six.vercel.app';
const getApiKey = () => (process.env.OPENROUTER_API_KEY || process.env.OPENROUTER_KEY || '').trim();
// openrouter/free picks one of the free models that are available right now, so
// the app keeps working when a single free model is retired.
const MODELS = (process.env.OPENROUTER_MODELS || 'openrouter/free').split(',').map((m) => m.trim());
const TIMEOUT_MS = 60000;

// Centralized, context-rich prompt templates
const toolPrompts = {
  'agents-md': (notes) => `
You are a senior engineer who sets up repositories for AI coding agents (Claude Code, Codex, Cursor and similar). From the notes below, write a complete AGENTS.md file in plain text sections (no Markdown symbols). Include:

1. Project overview in 3 lines.
2. Setup and run commands, exactly as given.
3. How to test and lint, and what must pass before a change is done.
4. Code style and conventions.
5. Folder map: what lives where.
6. Rules the agent must follow, including things it must never do or must ask before doing.
7. A short "when unsure" section.

Use only facts from the notes. Where something important is missing, add a line starting with TODO so the owner fills it in.

Notes:
${notes}
  `,

  'mcp-tool-design': (api) => `
You are an expert in the Model Context Protocol (MCP). Design the MCP tools an AI assistant should get for the API below. Plain text only, no Markdown. For each tool give:

1. Name (snake_case) and a one-line description written for the AI model, saying when to use it.
2. Inputs with types, which are required, and allowed values.
3. What it returns.
4. Read or write, and whether a human must confirm it.
5. Permission rule: whose access it runs with.

Then list: tools you deliberately left out and why, rate limits, logging, and a dry-run mode for writes. Prefer small, specific tools over one generic "run query" tool.

API and users:
${api}
  `,

  'rag-blueprint': (needs) => `
You are a retrieval-augmented generation (RAG) architect. Write a practical RAG plan for the situation below, in plain text (no Markdown). Cover:

1. Document preparation: parsing, OCR, tables, cleaning.
2. Chunking: method, size, overlap, and what metadata to attach to each chunk.
3. Search: keyword, embeddings or hybrid, filters (including access control), reranking, how many chunks to send.
4. Answering: prompt rules, citations, saying "I don't know".
5. Freshness: how to update the index when documents change.
6. Evaluation: 5 example test questions with the document that should be found, and the metrics to track.
7. The simplest version to ship first.

Situation:
${needs}
  `,

  'eval-set': (feature) => `
You are an LLM evaluation engineer. Create a test set for the AI feature below. Plain text, no Markdown. Give 15 test cases, numbered. For each: the input, what a correct answer must contain or look like, and why the case matters. Include normal cases, hard cases, wrong or messy inputs, other languages, and attempts to break the rules. Then give a short scoring rubric and say which cases could be checked by code and which need a human or an AI judge.

Feature:
${feature}
  `,

  'prompt-injection-check': (prompt) => `
You are an AI security reviewer. Analyze the system prompt or agent setup below for prompt injection and misuse risks. Plain text, no Markdown. Give:

1. The 5 most likely attacks, each with a short example of the malicious text and where it could hide (user message, email, web page, document, tool result).
2. What could go wrong for each: data leak, wrong action, cost, reputation.
3. Fixes that do not depend on the prompt alone: fewer tools, narrower permissions, human confirmation, output checks, logging.
4. A rewritten, safer version of the prompt.

Be concrete. Never claim a prompt can be made fully injection-proof.

Setup:
${prompt}
  `,

  'system-prompt': (idea) => `
You are a prompt engineer. Turn the idea below into a production-ready system prompt. Plain text, no Markdown symbols. Structure it as: role and goal, audience, rules (always / never), how to use provided context, when to say "I don't know" or hand off to a human, output format, tone and length, and two short example exchanges. After the prompt, list 5 test messages to try it with.

Idea:
${idea}
  `,

  'explain-code': (code) => `
You are an expert software engineer and technical writer. Provide a comprehensive, step-by-step explanation of the following code snippet in plain text only. Do not use Markdown, headings, or code blocks. Cover:

1. Overall Purpose: What problem does it solve?
2. Key Components: Describe each function, variable, and control flow.
3. Behavior: How data moves through the code.
4. Edge Cases & Improvements: Potential pitfalls and suggestions for optimization.

Code:
${code}
  `,

  'fix-bug': (code) => `
You are a seasoned developer and code review expert. Analyze the following code in plain text only (no Markdown, no code blocks). Identify any bugs, logical errors, or poor practices, and provide:

1. List of Issues: Numbered list explaining each defect or anti-pattern.
2. Corrected Code: A clean, refactored version with comments.
3. Rationale: Brief explanation of why each change improves the code.

Original Code:
${code}
  `,

  'generate-regex': (prompt) => `
You are a regex architect and educator. Craft a regular expression to satisfy the following requirements in plain text only (no Markdown, no code blocks). Include:

1. Pattern Description: Human-readable summary of what it matches.
2. Regex Pattern: The final expression.
3. Component Breakdown: Explain each part of the pattern.
4. Test Examples: At least three examples that match and three that do not.

Requirement:
${prompt}
  `,
  
  'refactor-code': (code) => `
You are a senior software engineer specializing in code quality and maintainability. Refactor the following code to improve its structure, readability, and efficiency. Provide your response in plain text only (no Markdown, no code blocks). Include:

1. Issues Identified: List key problems with the original code.
2. Refactored Code: The improved version in plain text.
3. Improvements Made: Explanation of changes and their benefits.

Original Code:
${code}
  `,
  
  'generate-docs': (code) => `
You are a technical documentation specialist. Create comprehensive documentation for the following code in plain text only (no Markdown, no code blocks). Include:

1. Function/Class Overview: Brief description of purpose and functionality.
2. Parameters: List and describe each input parameter.
3. Return Value: Description of what the function returns.
4. Usage Examples: At least two practical examples.
5. Exceptions: Any errors that might be thrown.

Code to Document:
${code}
  `,
  
  'code-review': (code) => `
You are a principal engineer conducting a code review. Analyze the following code for best practices, potential issues, and improvement opportunities. Provide your feedback in plain text only (no Markdown, no code blocks). Structure your response as:

1. Summary: Overall assessment of code quality.
2. Strengths: Positive aspects of the implementation.
3. Issues: Specific problems or concerns with line references.
4. Recommendations: Actionable suggestions for improvement.
5. Best Practices: Relevant coding standards or patterns.

Code for Review:
${code}
  `,
  
  'generate-unit-tests': (code) => `
You are a QA engineer specializing in unit testing. Create comprehensive unit tests for the following function in plain text only (no Markdown, no code blocks). Include:

1. Test Strategy: Approach for testing this function.
2. Test Cases: At least 5 test cases covering normal, edge, and error conditions.
3. Expected Outcomes: What each test should produce.
4. Test Implementation: Plain text representation of test code.

Function to Test:
${code}
  `,
  
  'optimize-performance': (code) => `
You are a performance optimization expert. Analyze the following code for efficiency issues and provide optimizations. Respond in plain text only (no Markdown, no code blocks). Include:

1. Performance Issues: Identified bottlenecks or inefficiencies.
2. Optimized Code: Improved version with explanations.
3. Complexity Analysis: Time/space complexity before and after.
4. Benchmark Suggestions: How to measure improvements.

Code to Optimize:
${code}
  `,
  
  'convert-language': (request) => `
You are a polyglot programming expert. Convert the following code from one programming language to another as requested. Provide your response in plain text only (no Markdown, no code blocks). Include:

1. Source Analysis: Key patterns in the original language.
2. Target Implementation: Converted code in the new language.
3. Language Differences: Notable syntactic or semantic changes.
4. Considerations: Potential issues or adaptations needed.

Conversion Request:
${request}
  `,
  
  'design-patterns': (prompt) => `
You are a software architect specializing in design patterns. Implement the requested design pattern in the specified programming language. Provide your response in plain text only (no Markdown, no code blocks). Include:

1. Pattern Overview: Explanation of the design pattern's purpose.
2. Implementation: Code example following the pattern.
3. Use Cases: When and why to use this pattern.
4. Benefits: Advantages of this approach.

Request:
${prompt}
  `,
  
  'security-audit': (code) => `
You are a cybersecurity expert specializing in application security. Conduct a security audit of the following code. Provide your findings in plain text only (no Markdown, no code blocks). Structure as:

1. Security Risks: Identified vulnerabilities with severity ratings.
2. Exploitation Scenarios: How each vulnerability could be exploited.
3. Remediation: Specific fixes for each issue.
4. Best Practices: Security principles to follow.

Code to Audit:
${code}
  `,
  
  'database-query': (prompt) => `
You are a database expert and SQL optimizer. Create or optimize the database query as requested. Provide your response in plain text only (no Markdown, no code blocks). Include:

1. Query Purpose: What data is being retrieved or manipulated.
2. SQL Query: The final query in plain text.
3. Explanation: How the query works and its components.
4. Optimization Notes: Performance considerations or improvements.
5. Usage Examples: How to execute or integrate the query.

Request:
${prompt}
  `
};

// Remove Markdown decoration but leave code untouched: names such as my_var,
// expressions such as a * b and comments starting with # must survive.
function stripMarkdown(text) {
  return text
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/^[ \t]*```.*$/gm, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/^#{2,6}[ \t]+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function aiError(status, publicMessage, detail) {
  return Object.assign(new Error(detail || publicMessage), { status, publicMessage });
}

// Free, keyless fallback (Pollinations, anonymous tier: about one request every few seconds per server).
const FREE_URL = process.env.FREE_AI_URL || 'https://text.pollinations.ai/openai';
const FREE_MODEL = process.env.FREE_AI_MODEL || 'openai';
let gatewayBlockedUntil = 0; // skip the gateway for a while after it refuses (e.g. no credit card on the account)

const URLS = { gateway: () => GATEWAY_URL, openrouter: () => API_URL, free: () => FREE_URL };
const KEYS = { gateway: () => gatewayToken(), openrouter: () => getApiKey(), free: () => 'free' };

async function callModel(model, content, provider = 'openrouter') {
  const response = await fetch(URLS[provider](), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KEYS[provider]()}`,
      'HTTP-Referer': SITE_URL,
      'X-Title': 'PromptForge',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4000,
      messages: [
        { role: 'system', content: 'You are an expert developer assistant. Answer in plain text.' },
        { role: 'user', content },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await response.json().catch(() => ({}));
  const error = data.error || data.choices?.[0]?.error;
  if (!response.ok || error) {
    const status = Number(error?.code) || response.status;
    if (provider === 'gateway' && (status === 401 || status === 403)) gatewayBlockedUntil = Date.now() + 10 * 60 * 1000;
    if (provider === 'free' && (status === 402 || status === 429)) throw aiError(503, 'The free AI is busy (one answer every 45 seconds). Please try again in a minute.', `${status} from free AI: ${error?.message || error}`);
    if (status === 429) throw aiError(503, 'The AI is busy right now. Please try again in a minute.', `429 from ${model}: ${error?.message}`);
    throw aiError(503, undefined, `${status} from ${model}: ${error?.message}`);
  }
  const text = stripMarkdown(data.choices?.[0]?.message?.content || '');
  if (!text) throw aiError(503, undefined, `Empty answer from ${model}`);
  return text;
}

/** The models to try, in order: AI Gateway, OpenRouter (if a key is set), then the free keyless service. */
function attempts() {
  const list = [];
  const gatewayOk = gatewayToken() && Date.now() > gatewayBlockedUntil;
  if (gatewayOk) GATEWAY_MODELS.forEach((model) => list.push(['gateway', model]));
  if (getApiKey()) [...MODELS, MODELS[MODELS.length - 1]].forEach((model) => list.push(['openrouter', model]));
  list.push(['free', FREE_MODEL], ['free', FREE_MODEL]);
  if (gatewayOk) list.push(['gateway', GATEWAY_MODELS[0]]); // one last try on the first choice
  return list;
}

const aiReady = () => true; // the free keyless service is always available as a last resort

async function processPrompt(toolId, prompt) {
  const list = attempts();
  if (!list.length) throw aiError(503, 'The AI service is not set up yet.', 'No AI Gateway token and no OPENROUTER_API_KEY');
  const content = toolPrompts[toolId](prompt);
  let lastError;
  for (const [i, [provider, model]] of list.entries()) {
    if (provider === 'free' && list[i - 1]?.[0] === 'free') await new Promise((r) => setTimeout(r, 3000)); // anonymous rate limit
    try {
      return await callModel(model, content, provider);
    } catch (error) {
      console.error(`AI attempt failed (${provider}):`, error.message);
      lastError = error;
    }
  }
  throw lastError;
}

/** Express middleware: keeps the request's Vercel OIDC token for the AI calls it makes. */
const rememberOidc = (req, res, next) => requestContext.run({ oidcToken: req.headers['x-vercel-oidc-token'] || '' }, next);

module.exports = { processPrompt, getApiKey, aiReady, rememberOidc };
