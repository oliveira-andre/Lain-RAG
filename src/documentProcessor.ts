import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf"
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter'
import { type TextSplitterConfig } from './config.ts'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

export class DocumentProcessor {
    private pdfPath: string
    private textSplitterConfig: TextSplitterConfig

    constructor(pdfPath: string, textSplitterConfig: TextSplitterConfig) {
        this.pdfPath = pdfPath
        this.textSplitterConfig = textSplitterConfig
    }

    private async resolvePdfPaths(): Promise<string[]> {
        const stats = await stat(this.pdfPath)
        if (!stats.isDirectory()) {
            return [this.pdfPath]
        }

        const entries = await readdir(this.pdfPath)
        return entries
            .filter(name => name.toLowerCase().endsWith('.pdf'))
            .sort()
            .map(name => join(this.pdfPath, name))
    }

    async loadAndSplit() {
        const pdfPaths = await this.resolvePdfPaths()
        console.log(`📁 Found ${pdfPaths.length} PDF file(s) in ${this.pdfPath}`);

        const rawDocuments = []
        for (const path of pdfPaths) {
            const loader = new PDFLoader(path)
            const pages = await loader.load()
            console.log(`📄 Loaded ${pages.length} pages from ${path}`);
            rawDocuments.push(...pages)
        }

        const splitter = new RecursiveCharacterTextSplitter(
            this.textSplitterConfig
        )
        const documents = await splitter.splitDocuments(rawDocuments)
        console.log(`✂️  Split into ${documents.length} chunks`);

        return documents.map(doc => ({
            ...doc,
            metadata: {
                source: doc.metadata.source,
            }
        }))
    }
}