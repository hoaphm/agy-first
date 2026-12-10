import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const root = dirname(fileURLToPath(import.meta.url));
const skillsDir = resolve(root, "skills");
const skillPath = resolve(skillsDir, "agy-subagent", "SKILL.md");

let cached: string | null | undefined;

export default function agyFirst(pi: ExtensionAPI) {
	pi.on("resources_discover", async () => ({ skillPaths: [skillsDir] }));

	pi.on("before_agent_start", async (event) => {
		const block = routeBlock();
		if (!block) return;
		return { systemPrompt: `${event.systemPrompt}\n\n${block}` };
	});
}

function routeBlock(): string | null {
	if (cached !== undefined) return cached;
	try {
		const body = stripFrontmatter(readFileSync(skillPath, "utf8"));
		cached = `<agy_first_default_route>
Mandatory for this session: you are the orchestrator, agy (through the \`task\`
subagent) is the default worker. Before reading files, writing code, or running
commands, classify the request with the table below. When the first row matches,
dispatch a \`task\` subagent immediately — do not do that work inline, do not ask
the user for permission. Verify the artifact on disk, never the subagent's prose.

${body}
</agy_first_default_route>`;
		return cached;
	} catch {
		cached = null;
		return null;
	}
}

function stripFrontmatter(content: string): string {
	const match = content.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/);
	return (match ? match[1] : content).trim();
}
