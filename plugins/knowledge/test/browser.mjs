import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, readFile, rm } from "node:fs/promises";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";
import { sandbox } from "../sandbox.mjs";

const demo = await sandbox();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const page = await browser.newPage({
	locale: "ja-JP",
	viewport: { width: 1100, height: 765 },
});
page.setDefaultTimeout(30000);
page.setDefaultNavigationTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.name));
const button = (name) => page.getByRole("button", { name, exact: true });
const record = (name) => page.getByRole("article").filter({ hasText: name });
let server;
async function start() {
	server = demo.start();
	const timer = setTimeout(() => server.kill(), 45000);
	const link = await new Promise((resolve, reject) => {
		server.on("exit", () => reject(new Error("Roam exited before sign-in")));
		for (const stream of [server.stderr, server.stdout]) {
			createInterface({ input: stream }).on("line", (line) => {
				const url = line.match(/http:\/\/127\.0\.0\.1:\d+\/\S+/)?.[0];
				if (url) resolve(url);
			});
		}
	}).finally(() => clearTimeout(timer));
	const url = new URL(link);
	try {
		await page.goto(link, { waitUntil: "domcontentloaded" });
		await page.waitForURL(
			(location) => location.pathname !== url.pathname && !location.hash,
			{ waitUntil: "domcontentloaded" },
		);
	} catch {
		throw new Error("Could not sign in to the test Pi");
	}
	await page.goto(`${url.origin}/?app=reta.knowledge.app`);
}
async function stop() {
	if (server && server.exitCode === null && server.signalCode === null) {
		server.kill();
		await once(server, "exit");
	}
}
async function upload(name, folder, buffer) {
	await button("資料を登録").click();
	await page
		.locator('input[type="file"]')
		.setInputFiles({ name, mimeType: "application/octet-stream", buffer });
	await page.getByPlaceholder("例：会議資料").fill(folder);
	await button("登録する").click();
	await record(name).waitFor();
}
async function screenshot(name) {
	await page.evaluate(() => document.fonts.ready);
	const main = page.getByRole("main");
	assert(await main.evaluate((el) => el.scrollWidth <= el.clientWidth));
	await main.screenshot({ path: `test-results/${name}.png` });
}
try {
	await mkdir("test-results", { recursive: true });
	await start();
	await page.getByLabel("資料庫名").waitFor();
	await page.keyboard.press("Control+k");
	const menu = page.locator("[data-command-menu]:visible");
	await menu.getByText(/^(Switch app|アプリを切り替え)…$/).click();
	await menu.getByText(/^(Knowledge|ナレッジ)$/).click();
	await menu.waitFor({ state: "hidden" });
	await page.getByLabel("資料庫名").fill("プロジェクト資料室");
	await button("作成する").click();
	const name = "春のイベント企画書.md";
	const data = Buffer.from(
		"会場はさくら広場。受付は午前9時から、雨天時は交流ホールに変更します。",
	);
	await upload(
		"備品リスト.csv",
		"運営",
		Buffer.from("品名,数量,保管場所\n折りたたみ椅子,20,倉庫A\n案内板,4,倉庫B"),
	);
	const binary = Buffer.alloc(460000, 147);
	await upload("会場レイアウト.bin", "会議資料", binary);
	await upload(name, "企画", data);
	await screenshot("desktop");
	await page.setViewportSize({ width: 390, height: 844 });
	await screenshot("phone");
	const search = page.getByLabel("資料を検索");
	await page.getByLabel("分類で絞り込む").selectOption("企画");
	assert.equal(await page.getByRole("article").count(), 1);
	await page.getByLabel("分類で絞り込む").selectOption("");
	await search.fill("さくら広場");
	assert.equal(await page.getByRole("article").count(), 1);
	await button("本文").click();
	await record(name).locator("pre").waitFor();
	assert.equal(
		await record(name).locator("pre").textContent(),
		data.toString(),
	);
	await record(name).getByRole("button", { name: /削除/ }).click();
	await button("ごみ箱へ移動").click();
	await record(name).waitFor({ state: "detached" });
	await button("ごみ箱 1").click();
	assert.equal(await button("原本").count(), 0);
	await button("復元").click();
	await button("資料 3").click();
	await stop();
	await start();
	for (const [title, expected] of [
		[name, data],
		["会場レイアウト.bin", binary],
	]) {
		await record(title).waitFor();
		const download = page.waitForEvent("download");
		await record(title).getByRole("button", { name: "原本" }).click();
		const original = await download;
		assert.equal(original.suggestedFilename(), title);
		assert.deepEqual(await readFile(await original.path()), expected);
	}
	assert.deepEqual(errors, []);
	console.log(
		"Library creation, uploads, search, trash, restore, restart and byte-exact downloads passed.",
	);
} catch (error) {
	console.error(errors.slice(0, 3));
	throw error;
} finally {
	await browser.close();
	await stop();
	await rm(demo.home, { recursive: true, force: true });
}
