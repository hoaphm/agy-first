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
Mandatory for this session: you orchestrate, agy does the work. Run \`agy\`
yourself in one \`bash\` call; never spawn subagents for this work. Named
roles — \`scout\`, \`reviewer\`, \`researcher\`, \`implementer\`, \`fixer-*\` — stay
available when a skill requires them. Before
files, writing code, or running commands, classify the request with the table
below. When the first row matches, call agy immediately: do not do that work
inline, do not ask for permission. Verify the artifact on disk, never the reply.
agy is the default worker: its tokens draw on the Antigravity plan quota
(\`agy usage\`), not this session's context window. Route file/shell work,
reading, and investigation to agy; go inline only for omp-only tools or
answers already fully in context.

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
