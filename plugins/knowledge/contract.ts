import {
	arr,
	bool,
	editor,
	int,
	method,
	nul,
	obj,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { knowledge } from "./plugin.ts";

export const App = knowledge.app("app");
export const LibraryView = knowledge.view("library");
export const messages = knowledge.messages({
	en: {
		app: "Knowledge",
		library: "Document library",
		read: "Read originals",
		manage: "Manage documents",
	},
	ja: {
		app: "ナレッジ",
		library: "資料庫",
		read: "原本の閲覧",
		manage: "資料の管理",
	},
});

export const LIMIT = 10 * 1024 * 1024;
export const CHUNK = 192 * 1024;
export const CAPACITY = 100;
const Id = str({ min: 36, max: 36 });
const Name = str({ min: 1, max: 160 });
const Folder = str({ max: 48 });
const Size = int({ min: 1, max: LIMIT });
const Offset = int({ min: 0, max: LIMIT - 1 });
const Encoded = str({ min: 4, max: (CHUNK * 4) / 3 });
const Document = obj({
	id: Id,
	name: Name,
	folder: Folder,
	size: Size,
	created: int(),
	excerpt: str({ max: 480 }),
	deleted: bool(),
});
export const Catalog = arr(Document, { max: CAPACITY });
export type Entry = Static<typeof Document>;

export const Library = knowledge.thing("library", {
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { documents: Catalog, trash: Catalog },
	methods: {
		begin: method(
			obj({ name: Name, folder: Folder, size: Size }),
			obj({ id: Id }),
		),
		append: method(obj({ id: Id, offset: Offset, bytes: Encoded }), nul()),
		download: method(obj({ id: Id, offset: Offset }), obj({ bytes: Encoded })),
		setDeleted: method(obj({ id: Id, deleted: bool() }), nul()),
	},
	ticks: {
		read: {
			for: "people",
			label: messages.message("read"),
			gives: ["documents", "download"],
			atLeast: viewer,
		},
		manage: {
			for: "people",
			label: messages.message("manage"),
			gives: ["read", "trash", "setDeleted", "begin", "append"],
			atLeast: editor,
		},
	},
});
