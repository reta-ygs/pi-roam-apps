import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT, until } from "@earendil-works/pi-roam/v1";
import { kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { CHUNK, Library } from "../contract.ts";
import { knowledge } from "../plugin.ts";
import { libraryServer } from "../server.ts";

it("guards originals and trash by library role, including after a soft delete", async (t) => {
	const dir = await mkdtemp(join(tmpdir(), "knowledge-"));
	t.after(() => rm(dir, { force: true, recursive: true }));
	const server = libraryServer(dir);
	const k = await kindServer(
		{
			name: knowledge.name,
			root: fileURLToPath(new URL("../", import.meta.url)),
			server,
		},
		Library,
		BACKGROUND_CONTEXT,
	);
	t.after(() => k.close());
	const editor = await k.person("Editor");
	const reader = await k.person("Reader");
	const library = await k.thingIn(k.pi);
	await k.role(
		k.pi,
		library,
		{ kind: "person", person: reader.person },
		"viewer",
	);
	await k.role(
		k.pi,
		library,
		{ kind: "person", person: editor.person },
		"editor",
	);
	const content = Buffer.from("議事録".repeat(24000));
	const meta = { name: "notes.md", size: content.length, folder: "Minutes" };
	const id = await k.holding(editor, k.pi, library, async (ref, ctx) => {
		const { begin, append, documents } = ref;
		assert(begin && append && documents);
		await assert.rejects(() => begin({ ...meta, name: "../notes.md" }, ctx));
		const { id } = await begin(meta, ctx);
		await assert.rejects(() => append({ id, offset: 0, bytes: "YQ==" }, ctx));
		for (let offset = 0; offset < content.length; offset += CHUNK) {
			assert.deepEqual(documents.value, []);
			const bytes = content.subarray(offset, offset + CHUNK).toString("base64");
			await append({ id, offset, bytes }, ctx);
		}
		await until(
			documents,
			(rows) => rows.length === 1,
			within("uploaded", ctx),
		);
		return id;
	});
	await k.holding(reader, k.pi, library, async (ref, ctx) => {
		assert.equal(ref.begin, undefined);
		assert.equal(ref.append, undefined);
		assert.equal(ref.setDeleted, undefined);
		assert.equal(ref.trash, undefined);
		const { documents, download } = ref;
		assert(documents && download);
		assert.equal(documents.value[0].name, meta.name);
		assert.match(documents.value[0].excerpt, /議事録/);
		for (let offset = 0; offset < content.length; offset += CHUNK) {
			const chunk: { bytes: string } = await download({ id, offset }, ctx);
			assert.deepEqual(
				Buffer.from(chunk.bytes, "base64"),
				content.subarray(offset, offset + CHUNK),
			);
		}
	});
	const other = await k.thingIn(k.pi, "Other");
	await k.holding(editor, k.pi, other, async (ref, ctx) => {
		const { documents, download, setDeleted } = ref;
		assert(documents && download && setDeleted);
		assert.deepEqual(documents.value, []);
		await assert.rejects(() => download({ id, offset: 0 }, ctx));
		await assert.rejects(() => setDeleted({ id, deleted: true }, ctx));
	});
	for (const deleted of [true, false]) {
		await k.holding(editor, k.pi, library, async (ref, ctx) => {
			const { setDeleted, trash } = ref;
			assert(setDeleted && trash);
			await setDeleted({ id, deleted }, ctx);
			await until(
				trash,
				(rows) => rows.length === Number(deleted),
				within("trash updated", ctx),
			);
		});
		await k.holding(reader, k.pi, library, async (ref, ctx) => {
			const { documents, download: getOriginal } = ref;
			assert(documents && getOriginal);
			assert.equal(documents.value.length, Number(!deleted));
			const download = () => getOriginal({ id, offset: 0 }, ctx);
			if (deleted) await assert.rejects(download);
			else await download();
		});
	}
});
