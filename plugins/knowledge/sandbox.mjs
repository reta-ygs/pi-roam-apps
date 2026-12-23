import { spawn } from "node:child_process";
import { copyFile, mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export async function sandbox() {
	const home = await mkdtemp(join(tmpdir(), "pi-knowledge-"));
	const dir = join(home, "pi");
	const target = join(dir, "plugins", "knowledge");
	await mkdir(target, { recursive: true });
	for (const file of [
		"package.json",
		"README.md",
		"plugin.json",
		"plugin.ts",
		"server.ts",
		"web.tsx",
		"contract.ts",
		"documents.tsx",
		"knowledge.module.css",
	]) {
		await copyFile(new URL(file, import.meta.url), join(target, file));
	}

	function start({ port = 0, interactive = false } = {}) {
		const cli =
			process.env.ROAM_TEST_CLI ??
			resolve("../../node_modules/@earendil-works/pi-roam/dist/pi-roam.js");
		return spawn(
			process.execPath,
			[cli, "server", "--dir", dir, "--port", String(port)],
			{
				cwd: home,
				env: { HOME: home, PATH: process.env.PATH },
				stdio: interactive ? "inherit" : ["ignore", "pipe", "pipe"],
			},
		);
	}

	return { home, start };
}
