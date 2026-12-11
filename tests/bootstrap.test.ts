import { test, expect } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import plugin from "../index.ts";

const ROOT = resolve(import.meta.dir, "..");

type InjectedMessage = { role: string; content: Array<{ type: string; text?: string }> };
type ContextResult = { messages: InjectedMessage[] };

function isContextResult(value: unknown): value is ContextResult {
	return (
		typeof value === "object" &&
		value !== null &&
		"messages" in value &&
		Array.isArray(value.messages)
	);
}

test("bootstrap injects a quoted runner operand that resolves from outside the repo", async () => {
	// library boundary: registry only implements the `on` hook the extension uses
	const handlers = new Map<string, (event: unknown) => unknown>();
	const registry = {
		on: (name: string, fn: (event: unknown) => unknown) => handlers.set(name, fn),
	};
	plugin(registry as unknown as Parameters<typeof plugin>[0]);

	const produced = await handlers.get("context")!({ messages: [] });
	expect(isContextResult(produced)).toBe(true);
	if (!isContextResult(produced)) return;
	const [message] = produced.messages;
	expect(message.role).toBe("user");
	const [part] = message.content;
	expect(part.type).toBe("text");
	const text = part.text ?? "";
	expect(text).toContain("agy-first bootstrap for pi");
	expect(text).not.toContain("{{AGY_FIRST_RUNNER}}");

	const example = text.match(/^bash (\S.*?) standard\|mechanical /m);
	expect(example).toBeTruthy();
	if (!example) return;
	const operand = example[1];
	expect(operand.startsWith("'")).toBe(true);

	const outside = mkdtempSync(join(tmpdir(), "agy-first-bootstrap-"));
	try {
		const shell = spawnSync("bash", ["-c", `printf %s ${operand}`], {
			cwd: outside,
			encoding: "utf8",
		});
		expect(shell.status).toBe(0);
		const runnerPath = shell.stdout.trim();
		expect(runnerPath).toBe(resolve(ROOT, "scripts", "run_verified.sh"));
		expect(existsSync(runnerPath)).toBe(true);
	} finally {
		rmSync(outside, { recursive: true, force: true });
	}
});
