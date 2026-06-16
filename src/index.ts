import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/huggingface_transformers";
import { CONFIG } from "./config.ts";
import { DocumentProcessor } from "./documentProcessor.ts";
import { type PretrainedOptions } from "@huggingface/transformers";
import { Neo4jVectorStore } from "@langchain/community/vectorstores/neo4j_vector";
import { ChatOpenAI } from "@langchain/openai";
import { AI } from "./ai.ts";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";

let _neo4jVectorStore: Neo4jVectorStore | null = null

async function clearAll(vectorStore: Neo4jVectorStore, nodeLabel: string): Promise<void> {
    console.log("🗑️  Removing all existing documents...");
    await vectorStore.query(
        `MATCH (n:\`${nodeLabel}\`) DETACH DELETE n`
    )
    console.log("✅ Documents removed successfully\n");
}

async function ingestDocuments(vectorStore: Neo4jVectorStore, nodeLabel: string): Promise<void> {
    const documentProcessor = new DocumentProcessor(
        CONFIG.pdf.path,
        CONFIG.textSplitter,
    )
    const documents = await documentProcessor.loadAndSplit()

    await clearAll(vectorStore, nodeLabel)
    for (const [index, doc] of documents.entries()) {
        console.log(`✅ Adding document ${index + 1}/${documents.length}`);
        await vectorStore.addDocuments([doc])
    }
    console.log("\n✅ Database populated successfully!\n");
}

// ==================== STATIC FILE SERVING (template/) ====================
const CONTENT_TYPES: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".gif": "image/gif",
    ".png": "image/png",
    ".svg": "image/svg+xml",
}

async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const root = resolve(CONFIG.server.templateDir)
    const urlPath = (req.url ?? "/").split("?")[0]!
    const filePath = resolve(root, "." + (urlPath === "/" ? "/index.html" : urlPath))

    // Prevent path traversal outside of the template directory.
    if (filePath !== root && !filePath.startsWith(root + sep)) {
        res.writeHead(403).end("Forbidden")
        return
    }

    try {
        const data = await readFile(filePath)
        const ext = filePath.slice(filePath.lastIndexOf("."))
        res.writeHead(200, { "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream" })
        res.end(data)
    } catch {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found")
    }
}

async function readJsonBody(req: IncomingMessage): Promise<any> {
    let raw = ""
    for await (const chunk of req) raw += chunk
    return raw ? JSON.parse(raw) : {}
}

try {
    console.log("🚀 Initializing Embeddings system with Neo4j...\n");

    const embeddings = new HuggingFaceTransformersEmbeddings({
        model: CONFIG.embedding.modelName,
        pretrainedOptions: CONFIG.embedding.pretrainedOptions as PretrainedOptions
    })

    const nlpModel = new ChatOpenAI({
        temperature: CONFIG.openRouter.temperature,
        maxRetries: CONFIG.openRouter.maxRetries,
        modelName: CONFIG.openRouter.nlpModel,
        openAIApiKey: CONFIG.openRouter.apiKey,
        configuration: {
            baseURL: CONFIG.openRouter.url,
            defaultHeaders: CONFIG.openRouter.defaultHeaders
        }
    })

    _neo4jVectorStore = await Neo4jVectorStore.fromExistingGraph(
        embeddings,
        CONFIG.neo4j
    )

    await ingestDocuments(_neo4jVectorStore, CONFIG.neo4j.nodeLabel)

    const ai = new AI({
        nlpModel,
        debugLog: console.log,
        vectorStore: _neo4jVectorStore,
        promptConfig: CONFIG.promptConfig,
        templateText: CONFIG.templateText,
        topK: CONFIG.similarity.topK,
    })

    // ==================== HTTP SERVER ====================
    const server = createServer(async (req, res) => {
        // The chat input submitted from the template UI arrives here as the RAG question.
        if (req.method === "POST" && (req.url ?? "").split("?")[0] === "/ask") {
            try {
                const { question } = await readJsonBody(req)
                if (!question || typeof question !== "string") {
                    res.writeHead(400, { "Content-Type": "application/json" })
                    res.end(JSON.stringify({ error: "Invalid question." }))
                    return
                }

                console.log(`\n📌 QUESTION: ${question}`);
                const result = await ai.answerQuestion(question)
                res.writeHead(200, { "Content-Type": "application/json" })
                res.end(JSON.stringify({ answer: result.answer ?? null, error: result.error ?? null }))
            } catch (error) {
                console.error("error", error)
                res.writeHead(500, { "Content-Type": "application/json" })
                res.end(JSON.stringify({ error: "Internal error while processing the question." }))
            }
            return
        }

        if (req.method === "GET") {
            await serveStatic(req, res)
            return
        }

        res.writeHead(405).end("Method not allowed")
    })

    server.listen(CONFIG.server.port, () => {
        console.log(`\n🌐 Console at http://localhost:${CONFIG.server.port}\n`);
    })

    const shutdown = async () => {
        console.log("\n👋 Shutting down...");
        server.close()
        await _neo4jVectorStore?.close()
        process.exit(0)
    }
    process.on("SIGINT", shutdown)
    process.on("SIGTERM", shutdown)

} catch (error) {
    console.error('error', error)
    await _neo4jVectorStore?.close()
}
