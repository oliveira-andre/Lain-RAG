# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A RAG (retrieval-augmented generation) pipeline that ingests PDFs, embeds them into a Neo4j vector store, and answers questions in the persona of "Lain" (from *Serial Experiments Lain*). Embeddings run locally via HuggingFace Transformers; the chat/NLP model is called remotely through OpenRouter (using the OpenAI-compatible `ChatOpenAI` client).

## Commands

```bash
npm run infra:up      # start Neo4j via docker-compose (waits for healthy)
npm run start         # run the full pipeline once
npm run dev           # same, with --watch for live reload
npm run infra:down    # stop Neo4j and delete its volumes
```

There is **no build step**. TypeScript runs directly on Node 22 via `node --experimental-strip-types`. `tsconfig.json` is `noEmit` — it exists for editor/type-checking only (strict mode, `noUncheckedIndexedAccess`). There are no tests, linter, or formatter configured.

Requires a `.env` file (loaded via `node --env-file`). Copy `env.example` and fill in `OPENROUTER_*`, `NLP_MODEL`, `EMBEDDING_MODEL`, and `NEO4J_*`. Neo4j defaults to `neo4j/password` on bolt `7687` (browser `7474`).

## Architecture

The entire run is a single top-level `try/finally` in [src/index.ts](src/index.ts), executed in order:

1. **Ingest** — `DocumentProcessor` ([src/documentProcessor.ts](src/documentProcessor.ts)) loads PDFs (a single file *or* every `.pdf` in a directory — currently `./docs`), splits them with `RecursiveCharacterTextSplitter`, and strips metadata down to `source`.
2. **Embed + store** — `Neo4jVectorStore.fromExistingGraph` connects local HuggingFace embeddings to Neo4j. `clearAll()` wipes existing `Chunk` nodes, then documents are added one at a time.
3. **Query** — a hardcoded list of questions in `index.ts` is run through the `AI` class; each answer is written to `./docs` as `resposta-*.md`.

`AI` ([src/ai.ts](src/ai.ts)) is the core RAG chain — a LangChain `RunnableSequence` of two bound methods:
- `retrieveVectorSearchResults`: similarity search (top-K), filters chunks by score `> 0.5`, joins them into a context string. Returns an `error` on `ChainState` if nothing is found.
- `generateNLPResponse`: short-circuits if `error` is set, otherwise fills the prompt template and calls the model.

State flows through these as a single `ChainState` object (`question → context → answer | error`).

### Config and prompts

[src/config.ts](src/config.ts) exports one frozen `CONFIG` object and is the single source of truth for all tuning (chunk size/overlap, top-K, temperature, Neo4j labels/index, embedding dtype). It reads env vars **and prompt files at module load time** via `readFileSync` — so a missing prompt file crashes the whole app on import.

The Lain persona is fully externalized, not hardcoded:
- `prompts/answerPrompt.json` — role, task, instructions, tone/language/format constraints. `AI.generateNLPResponse` spreads these fields into the template.
- `prompts/template.txt` — the prompt template string with `{role}`, `{task}`, `{question}`, `{context}`, etc. placeholders.

> **Gotcha:** `prompts/template.txt` is required by `config.ts` but is currently **missing** from the repo. The app cannot start without it.

## Conventions

- ESM only (`"type": "module"`); relative imports use explicit `.ts` extensions (`allowImportingTsExtensions`).
- Console/log output and user-facing strings are in **Portuguese**; the Lain answers themselves are in English (per `answerPrompt.json`).
- `.tool-versions` pins Node `22.14.0` while `package.json` `engines` says `22.13.1` — both are Node 22.x.
