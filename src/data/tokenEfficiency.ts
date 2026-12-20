/**
 * Token efficiency benchmark — measured, not claimed.
 *
 * Source of truth: the "Token Efficiency" table published in the knot and
 * knot-server READMEs, produced by scripts/token_savings_benchmark.py and
 * stored in .perf_metrics/token_savings.json of the knot repository.
 *
 * Both sides count the exact bytes an LLM would receive as tool output, with
 * OpenAI's cl100k_base tokenizer (tiktoken).
 */
import type { TokenEfficiencyRow, TokenEfficiencyTotal } from './types'

export const tokenEfficiencyRows: readonly TokenEfficiencyRow[] = [
  {
    repo: 'spring-ai',
    language: 'Java',
    task: 'discovery',
    question: 'How does the chat client run the advisor chain?',
    knotTokens: 675,
    readTokens: 12582,
    reduction: 94.6,
  },
  {
    repo: 'spring-ai',
    language: 'Java',
    task: 'callers',
    question: 'Who uses ToolCallingManager?',
    knotTokens: 3877,
    readTokens: 46324,
    reduction: 91.6,
  },
  {
    repo: 'spring-ai',
    language: 'Java',
    task: 'explore',
    question: 'Structure of DefaultChatClient.java',
    knotTokens: 4226,
    readTokens: 10206,
    reduction: 58.6,
  },
  {
    repo: 'puppeteer',
    language: 'TypeScript',
    task: 'discovery',
    question: 'How is a CDP session created?',
    knotTokens: 352,
    readTokens: 4462,
    reduction: 92.1,
  },
  {
    repo: 'puppeteer',
    language: 'TypeScript',
    task: 'callers',
    question: 'Who calls createCDPSession?',
    knotTokens: 704,
    readTokens: 46060,
    reduction: 98.5,
  },
  {
    repo: 'puppeteer',
    language: 'TypeScript',
    task: 'explore',
    question: 'Structure of the Page API',
    knotTokens: 5558,
    readTokens: 28856,
    reduction: 80.7,
  },
  {
    repo: 'knot',
    language: 'Rust',
    task: 'discovery',
    question: 'How are call intents resolved?',
    knotTokens: 747,
    readTokens: 52577,
    reduction: 98.6,
  },
  {
    repo: 'knot',
    language: 'Rust',
    task: 'callers',
    question: 'Who calls format_references_result?',
    knotTokens: 111,
    readTokens: 18929,
    reduction: 99.4,
  },
  {
    repo: 'knot',
    language: 'Rust',
    task: 'explore',
    question: 'Structure of the graph query module',
    knotTokens: 4911,
    readTokens: 28855,
    reduction: 83.0,
  },
  {
    repo: 'spring-petclinic',
    language: 'Java',
    task: 'endpoints',
    question: 'Every endpoint and its handler',
    knotTokens: 725,
    readTokens: 1277,
    reduction: 43.2,
  },
  {
    repo: 'spring-petclinic',
    language: 'Java',
    task: 'endpoints',
    question: 'Who serves GET /owners/42/pets/7/edit?',
    knotTokens: 78,
    readTokens: 1277,
    reduction: 93.9,
  },
  {
    repo: 'knot',
    language: 'Rust',
    task: 'deps',
    question: 'Which repositories depend on knot?',
    knotTokens: 20,
    readTokens: 2021,
    reduction: 99.0,
  },
  {
    repo: 'browser-control-mcp',
    language: 'Rust',
    task: 'deps',
    question: 'What does it depend on, transitively?',
    knotTokens: 33,
    readTokens: 3065,
    reduction: 98.9,
  },
  {
    repo: 'all repositories',
    task: 'repos',
    question: 'Which repositories are indexed, and what is each?',
    knotTokens: 303,
    readTokens: 835,
    reduction: 63.7,
  },
]

export const tokenEfficiencyTotal: TokenEfficiencyTotal = {
  tasks: 14,
  knotTokens: 22320,
  readTokens: 257326,
  reduction: 91.3,
  factor: '11.5×',
  saved: 235006,
}

/**
 * How each side of the benchmark is produced, per task type. The server side is
 * the MCP tool behind `POST /mcp`, which serves the same Markdown answer as the
 * knot CLI (the REST routes return larger structured JSON, so they are not measured).
 */
export const tokenEfficiencyMethodology = [
  {
    task: 'discovery',
    knotSide: 'knot search "<question>" --repo <r>',
    serverSide: 'search_hybrid_context',
    baseline: 'rg -l <keyword> plus a full read of the files that answer the question',
  },
  {
    task: 'callers',
    knotSide: 'knot callers "<symbol>" --repo <r>',
    serverSide: 'find_callers',
    baseline: 'rg -n "\\b<symbol>\\b" plus a full read of the first 5 distinct files with hits',
  },
  {
    task: 'explore',
    knotSide: 'knot explore "<file>" --repo <r>',
    serverSide: 'explore_file',
    baseline: 'full read of the file',
  },
  {
    task: 'endpoints',
    knotSide: 'knot endpoints [--method M] [--path P] --repo <r>',
    serverSide: 'list_endpoints',
    baseline: 'rg -n -A1 over the Spring MVC / JAX-RS mapping annotations',
  },
  {
    task: 'deps',
    knotSide: 'knot deps <r> [--reverse]',
    serverSide: 'list_repo_dependencies',
    baseline:
      'rg -l <name> over the build manifests (reverse) or ls -1 of the checkouts (forward), plus a full read of the manifests that declare the dependencies',
  },
  {
    task: 'repos',
    knotSide: 'knot repos',
    serverSide: 'list_repositories',
    baseline: 'ls -1 and rg --files | wc -l for every checkout',
  },
] as const

/**
 * Why the published numbers are a lower bound, and where knot is weakest.
 * Mirrors the caveats section of the README — publishing the weak spots is
 * part of the point of a measured benchmark.
 */
export const tokenEfficiencyNotes = [
  'The baseline is deliberately generous: greps are restricted to the source files of the language, so no changelogs, generated docs or node_modules inflate it.',
  'For discovery and deps the baseline gets oracle file selection — it reads only the files that actually answer the question, with zero wasted reads.',
  'For callers the baseline stops at 5 files, while a rigorous impact analysis would need every file with a textual hit.',
  'For endpoints the baseline reads no file at all: on spring-petclinic the grep alone answers. The full catalogue of a small application saves 43% because its 17 routes are literal strings a grep shows in full; matching a concrete URL against the route templates is where the grep stops being enough (93.9%).',
  'knot cost scales with the number of results, not with repository size. Callers answers list the references made from production code and count those made from test code (+N in tests). Listing them too (include_tests) brings the total saving to 85.1%: ToolCallingManager has 444 references, 358 of them in tests.',
  'The explore rows for large files are the least favourable code questions, because signatures plus docstrings are a large fraction of a well-documented file.',
  'list_files is left out of the table because it saves no tokens: a list of files costs about the same however it is printed, and it measured 14–23% more than rg --files plus wc -l. It is a navigation tool, for exactly the files that are indexed.',
] as const

/** Repositories the benchmark ran on, as indexed. */
export const tokenEfficiencyCorpus = [
  { repo: 'spring-ai', files: 3071, entities: 37014 },
  { repo: 'puppeteer', files: 1333, entities: 12354 },
  { repo: 'knot', files: 432, entities: 6731 },
  { repo: 'spring-petclinic', files: 64, entities: 5278 },
] as const

/** Checkouts whose build manifests the `deps` rows read. */
export const tokenEfficiencyDepsRepos = [
  'knot-lite',
  'knot-server',
  'browser-control-mcp',
  'cdp-browser-lite',
  'bidi-browser-lite',
] as const

export const tokenEfficiencyMethodologyUrl =
  'https://github.com/raultov/knot/blob/master/README.md#-token-efficiency--measured-not-claimed'
