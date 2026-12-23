import { randomUUID } from "node:crypto";
import { mkdir, open, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defineFacet, invalid } from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { CAPACITY, Catalog, CHUNK, type Entry, Library } from "./contract.ts";
import { knowledge } from "./plugin.ts";

const Index = knowledge.thingValue(Library, "index", {
	version: 1,
	schema: Catalog,
	empty: [],
});

function checkName(value: string) {
	const name = value.trim();
	if (
		!name ||
		name === "." ||
		name === ".." ||
		/[\\/\p{Cc}\p{Cf}]/u.test(name)
	) {
		throw invalid("args", "Invalid document or folder name");
	}
	return name;
}

function excerpt(name: string, content: Buffer) {
	if (!/\.(txt|md|markdown|csv|tsv)$/i.test(name)) return "";
	return Array.from(
		content.subarray(0, 2048).toString("utf8").replace(/\s+/gu, " ").trim(),
	)
		.slice(0, 240)
		.join("");
}

type Upload = {
	entry: Entry;
	parts: Buffer[];
	offset: number;
};

export function libraryServer(dataDir?: string) {
	return defineFacet((host) => {
		thingServer(host, Library, {
			values: [Index],
			implement: ({ self, thing }) => {
				const runtime = self.registry(ServerRuntime);
				const index = Index.at(self, thing);
				const catalog = index.value;
				const visible = (id: string) =>
					catalog.value.find((row) => row.id === id && !row.deleted);
				const directory = () =>
					join(dataDir ?? runtime.value.dataDir, knowledge.name, "originals");
				let upload: Upload | undefined;
				let timeout: ReturnType<typeof setTimeout> | undefined;

				return {
					documents: () =>
						self.derive([catalog], ([rows]) =>
							rows.filter((item) => !item.deleted),
						),
					trash: () =>
						self.derive([catalog], ([rows]) =>
							rows.filter((item) => item.deleted),
						),
					begin: async ({ name, size, folder }) => {
						if (catalog.value.length >= CAPACITY)
							throw invalid("args", "Library is full");
						const id = randomUUID();
						const entry = {
							id,
							name: checkName(name),
							folder: folder.trim() ? checkName(folder) : "",
							size,
							created: Date.now(),
							deleted: false,
							excerpt: "",
						};
						upload = { entry, offset: 0, parts: [] };
						clearTimeout(timeout);
						timeout = setTimeout(() => {
							upload = undefined;
						}, 120_000);
						timeout.unref();
						return { id };
					},
					append: async ({ id, offset, bytes }, ctx) => {
						if (!upload || upload.entry.id !== id || offset !== upload.offset) {
							throw invalid("args", "Upload expired or out of order");
						}
						const part = Buffer.from(bytes, "base64");
						const { entry, parts } = upload;
						if (
							part.length !== Math.min(CHUNK, entry.size - offset) ||
							part.toString("base64") !== bytes
						) {
							throw invalid("args", "Invalid document chunk");
						}
						parts.push(part);
						upload.offset += part.length;
						if (upload.offset < entry.size) return null;
						upload = undefined;
						clearTimeout(timeout);
						const content = Buffer.concat(parts);
						entry.excerpt = excerpt(entry.name, content);
						await mkdir(directory(), { recursive: true, mode: 0o700 });
						await writeFile(join(directory(), entry.id), content, {
							flag: "wx",
							mode: 0o600,
							flush: true,
						});
						return index.update((rows) => {
							if (rows.length >= CAPACITY)
								throw invalid("args", "Library is full");
							return [entry, ...rows];
						}, ctx);
					},
					download: async ({ id, offset }) => {
						const entry = visible(id);
						if (!entry || offset >= entry.size)
							throw invalid("args", "Document not available");
						const file = await open(join(directory(), entry.id), "r");
						try {
							const data = Buffer.alloc(Math.min(CHUNK, entry.size - offset));
							const { bytesRead } = await file.read(
								data,
								0,
								data.length,
								offset,
							);
							if (bytesRead !== data.length || !visible(id)) {
								throw invalid("args", "Document not available");
							}
							return { bytes: data.toString("base64") };
						} finally {
							await file.close();
						}
					},
					setDeleted: ({ id, deleted }, ctx) =>
						index.update((rows) => {
							const row = rows.find((item) => item.id === id);
							if (!row) throw invalid("args", "Document not available");
							row.deleted = deleted;
							return rows;
						}, ctx),
				};
			},
		});
	});
}

export default libraryServer();
