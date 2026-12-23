import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { chromium } from "playwright-core";

const cli =
	process.env.ROAM_TEST_CLI ??
	resolve("../../node_modules/@earendil-works/pi-roam/dist/pi-roam.js");
const home = await mkdtemp(join(tmpdir(), "roam-apps-"));
const options = { cwd: home, env: { HOME: home, PATH: process.env.PATH } };
const root = join(home, ".config/pi/plugins");
const extra = join(root, "extra");
const knowledge = process.env.KNOWLEDGE_DIR;
const exec = promisify(execFile);
let server;
let browser;
const errors = [];

async function install(source, name, files) {
	const target = join(root, name);
	await mkdir(target, { recursive: true });
	for (const file of [
		"README.md",
		"package.json",
		"plugin.json",
		"plugin.ts",
		"contract.ts",
		"web.tsx",
		...files,
	])
		await copyFile(join(source, file), join(target, file));
}

async function start() {
	server = spawn(process.execPath, [cli, "server", "--port", "0"], {
		...options,
		stdio: ["ignore", "pipe", "pipe"],
	});
	const timer = setTimeout(() => server.kill(), 60000);
	return new Promise((resolve, reject) => {
		server.on("exit", () => reject(new Error("Test server failed to start")));
		for (const stream of [server.stderr, server.stdout]) {
			createInterface({ input: stream }).on("line", (line) => {
				const url = line.match(/http:\/\/127\.0\.0\.1:\d+\/\S+/)?.[0];
				if (url) resolve(url);
			});
		}
	}).finally(() => clearTimeout(timer));
}

async function stop() {
	if (server && server.exitCode === null && server.signalCode === null) {
		server.kill();
		await once(server, "exit");
	}
}

async function signIn(page) {
	const link = await start();
	const { origin, pathname } = new URL(link);
	try {
		await page.goto(link, { waitUntil: "domcontentloaded" });
		await page.waitForURL((url) => url.pathname !== pathname && !url.hash, {
			waitUntil: "domcontentloaded",
		});
	} catch {
		throw new Error("Test sign-in failed");
	}
	return origin;
}

async function addApps() {
	await mkdir(extra);
	await writeFile(
		join(extra, "plugin.json"),
		JSON.stringify({
			name: "example.extra",
			title: "Extra",
			description: "Synthetic apps",
			version: "0.1.0",
		}),
	);
	await writeFile(join(extra, "README.md"), "# Extra\n\nSynthetic apps.\n");
	await writeFile(
		join(extra, "package.json"),
		JSON.stringify({ name: "example-extra", type: "module", private: true }),
	);
	await writeFile(
		join(extra, "web.tsx"),
		`
import { defineFacet, plugin, Translations } from "@earendil-works/pi-roam/v1";
import { AppsIcon, appView } from "@earendil-works/pi-roam/v1/web";
const fixture=plugin("example.extra");
const messages=fixture.messages({en:{fixture:"Fixture"}});
const entries=Array.from({length:6},(_,i)=>fixture.app("extra-"+i));
export default defineFacet((_host,self)=>{
 entries.forEach((id,i)=>appView(self,{id,title:messages.message("fixture"),listed:i!==5,icon:AppsIcon,component:()=>null}));
 self.contribute(Translations,messages.translations);
});
`,
	);
	await exec(process.execPath, [cli, "apply"], { ...options, timeout: 45000 });
}

try {
	await mkdir("test-results", { recursive: true });
	if (knowledge)
		await install(knowledge, "knowledge", [
			"server.ts",
			"documents.tsx",
			"knowledge.module.css",
		]);
	browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
	const page = await browser.newPage({
		locale: "ja-JP",
		reducedMotion: "reduce",
		viewport: { width: 1100, height: 750 },
	});
	page.setDefaultTimeout(30000);
	page.on("pageerror", (e) => errors.push(e.name));
	const app = (id) => page.locator(`[data-launch="${id}"]`);
	const set = page.getByRole("button", { name: "起動アプリに設定" });
	const restore = page.getByRole("button", { name: "標準ホームに戻す" });
	const original = page.locator('[data-app-tile="coding"]');
	const main = page.locator("[data-launcher]");
	const screenshot = async (name) => {
		await page.evaluate(() => document.fonts.ready);
		assert(await main.evaluate((el) => el.scrollWidth <= el.clientWidth));
		await main.screenshot({ path: `test-results/${name}.png` });
	};
	const origin = await signIn(page);
	await original.waitFor();
	await install(process.cwd(), "app-library", [
		"home.module.css",
		"tsconfig.json",
	]);
	await exec(process.execPath, [cli, "apply"], { ...options, timeout: 45000 });
	await page.goto(`${origin}/`);
	await original.waitFor();
	await page.goto(`${origin}/?app=reta.home.app`);
	await set.waitFor();
	await app("pi.coding.app").waitFor();
	await app("pi.home.app").waitFor();
	assert.equal(await app("reta.home.app").count(), 0);
	assert.equal(await app("pi.onboarding.app").count(), 0);
	assert.equal(await app("pi.chrome.plugins").count(), 0);
	if (knowledge) await app("reta.knowledge.app").waitFor();
	await screenshot("desktop");
	const db = new DatabaseSync(
		join(home, ".local/share/pi/pis/default/server/store.sqlite"),
		{ readOnly: true },
	);
	const { workspace } = db
		.prepare(
			'select workspace from "pi.things.store:pi.things.workspaces" where length(parent)=0',
		)
		.get();
	db.close();
	const direct = `${origin}/w/${workspace}?app=reta.home.app`;
	await page.goto(direct);
	await set.waitFor();
	if (knowledge) {
		await app("reta.knowledge.app").click();
		await page.getByLabel("資料庫名").waitFor();
		await page.goto(direct);
	}
	await set.click();
	await restore.waitFor();
	await page.goto(`${origin}/`);
	await restore.waitFor();
	await page.setViewportSize({ width: 390, height: 844 });
	await screenshot("phone");
	if (knowledge) {
		await app("reta.knowledge.app").click();
		await page.getByLabel("資料庫名").waitFor();
		await page.goto(`${origin}/`);
	}
	await app("pi.home.app").click();
	await original.waitFor();
	await page.goto(`${origin}/`);
	await restore.waitFor();
	await addApps();
	await app("example.extra.extra-0").waitFor();
	const search = page.getByRole("searchbox");
	await search.fill("fixture");
	assert.equal(await page.locator("[data-launch]").count(), 5);
	assert.equal(await app("example.extra.extra-5").count(), 0);
	await search.fill("absent");
	await page.getByText("一致するアプリはありません。").waitFor();
	await page.goto("about:blank");
	await stop();
	const restarted = await signIn(page);
	await restore.waitFor();
	await restore.click();
	await set.waitFor();
	await page.goto(`${restarted}/`);
	await original.waitFor();
	assert.deepEqual(errors, []);
	console.log(
		"Hot install, listed apps, navigation, live discovery, responsive layout, owner selection, restart and restore passed.",
	);
} finally {
	await browser?.close();
	await stop();
	await rm(home, { recursive: true, force: true });
}
