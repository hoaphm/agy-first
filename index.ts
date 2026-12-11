import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const MARKER = "agy-first bootstrap for pi";

const root = dirname(fileURLToPath(import.meta.url));
const skillsDir = resolve(root, "skills");
const skillPath = resolve(skillsDir, "agy-subagent", "SKILL.md");
const runnerPath = resolve(root, "scripts", "run_verified.sh");

let cached: string | null | undefined;

export default function agyFirst(pi: ExtensionAPI) {
	let injectBootstrap = true;

	pi.on("resources_discover", async () => ({ skillPaths: [skillsDir] }));

	pi.on("session_start", async () => {
		injectBootstrap = true;
	});

	// compaction drops the bootstrap message from history: put it back
	pi.on("session_compact", async () => {
		injectBootstrap = true;
	});

	pi.on("agent_end", async () => {
		injectBootstrap = false;
	});

	pi.on("context", async (event) => {
		if (!injectBootstrap) return;
		if (event.messages.some(containsMarker)) return;

		const block = routeBlock();
		if (!block) return;

		const insertAt = firstNonCompactionSummaryIndex(event.messages);
		return {
			messages: [
				...event.messages.slice(0, insertAt),
				{
					role: "user" as const,
					content: [{ type: "text" as const, text: block }],
					timestamp: Date.now(),
				},
				...event.messages.slice(insertAt),
			],
		};
	});
}

function routeBlock(): string | null {
	if (cached !== undefined) return cached;
	try {
		const body = stripFrontmatter(readFileSync(skillPath, "utf8"));
		cached = `<agy_first_default_route>
${MARKER}

Mandatory for this session: you orchestrate, agy does the work. Run agy
yourself in one bash call; never spawn subagents for this work. Named
roles — \`scout\`, \`reviewer\`, \`researcher\`, \`implementer\`, \`fixer-*\` — stay
available when a skill requires them. Before reading
files, writing code, or running commands, classify the request with the table
below. Native-only work stays native; the default-worker row dispatches to
agy immediately, without asking for permission. Verify the artifact on
disk, never the reply.

${body.replaceAll("{{AGY_FIRST_RUNNER}}", shellQuote(runnerPath))}
</agy_first_default_route>`;
		return cached;
	} catch {
		cached = null;
		return null;
	}
}

function shellQuote(path: string): string {
	return `'${path.replace(/'/g, `'\\''`)}'`;
}
function stripFrontmatter(content: string): string {
	const match = content.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/);
	return (match ? match[1] : content).trim();
}

function containsMarker(message: unknown): boolean {
	if (!message || typeof message !== "object" || !("content" in message)) return false;
	const { content } = message;
	if (typeof content === "string") return content.includes(MARKER);
	if (!Array.isArray(content)) return false;
	return content.some(isTextPartWithMarker);
}

function isTextPartWithMarker(part: unknown): boolean {
	if (!part || typeof part !== "object" || !("type" in part) || part.type !== "text") return false;
	return "text" in part && typeof part.text === "string" && part.text.includes(MARKER);
}

function firstNonCompactionSummaryIndex(messages: readonly unknown[]): number {
	let index = 0;
	while (isCompactionSummary(messages[index])) index += 1;
	return index;
}

function isCompactionSummary(entry: unknown): boolean {
	if (!entry || typeof entry !== "object" || !("role" in entry)) return false;
	return entry.role === "compactionSummary";
}
