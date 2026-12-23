import {
	AddIcon,
	CloseIcon,
	DeleteIcon,
	DownloadIcon,
	ErrorLine,
	FolderIcon,
	SearchIcon,
	type ThingViewProps,
	UndoIcon,
	useAction,
	useWatch,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import {
	CAPACITY,
	CHUNK,
	type Entry,
	LIMIT,
	type Library,
} from "./contract.ts";
import styles from "./knowledge.module.css";

type Props = Pick<ThingViewProps<typeof Library, ["documents"]>, "held">;

function size(bytes: number) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function normalized(s: string) {
	return s.normalize("NFKC").toLowerCase();
}

function encode(bytes: Uint8Array) {
	let raw = "";
	for (let offset = 0; offset < bytes.length; offset += 8192)
		raw += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
	return btoa(raw);
}

export function Documents({ held }: Props) {
	const { documents } = held.data;
	const { read, manage } = held.can;
	const trash = useWatch(manage?.trash);
	const action = useAction(held);
	const [inTrash, setTrash] = useState(false);
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState("");
	const [adding, setAdding] = useState(false);
	const [folder, setFolder] = useState("");
	const [file, setFile] = useState<File>();
	const [confirm, setConfirm] = useState<string>();
	const [progress, setProgress] = useState("");
	const [preview, setPreview] = useState<{ id: string; text: string }>();
	const deleted = Boolean(manage && inTrash);
	const entries = deleted ? (trash ?? []) : documents;
	const folders = Array.from(
		new Set(entries.map((row) => row.folder).filter(Boolean)),
	).sort();
	const active = folders.includes(filter) ? filter : "";
	const terms = normalized(query.trim()).split(/\s+/u);
	const rows = entries.filter((item) => {
		const text = normalized([item.name, item.folder, item.excerpt].join(" "));
		return (
			(!active || item.folder === active) &&
			terms.every((term) => text.includes(term))
		);
	});
	const full = documents.length + (trash?.length ?? 0) >= CAPACITY;
	const badSize = file && (file.size === 0 || file.size > LIMIT);
	function changeView(trashView: boolean) {
		setTrash(trashView);
		setPreview(undefined);
		setFilter("");
		setQuery("");
		setConfirm(undefined);
		closeForm();
	}

	function closeForm() {
		setAdding(false);
		setFile(undefined);
		setFolder("");
	}

	async function upload() {
		if (!manage || !file || badSize || action.pending) return;
		const result = await action.run(async (ctx) => {
			const { id } = await manage.begin(
				{ name: file.name, size: file.size, folder },
				ctx,
			);
			for (let offset = 0; offset < file.size; offset += CHUNK) {
				const part = await file.slice(offset, offset + CHUNK).arrayBuffer();
				await manage.append(
					{ id, offset, bytes: encode(new Uint8Array(part)) },
					ctx,
				);
				setProgress(
					`${Math.round((100 * (offset + part.byteLength)) / file.size)}%`,
				);
			}
		});
		setProgress("");
		if (result.kind === "done") changeView(false);
	}

	async function showText(item: Entry) {
		if (!read || action.pending) return;
		if (preview?.id === item.id) {
			setPreview(undefined);
			return;
		}
		const result = await action.run((ctx) =>
			read.download({ id: item.id, offset: 0 }, ctx),
		);
		if (result.kind === "done") {
			const value = Uint8Array.from(atob(result.value.bytes), (ch) =>
				ch.charCodeAt(0),
			);
			const text = new TextDecoder().decode(value, {
				stream: item.size > CHUNK,
			});
			setPreview({ id: item.id, text });
		}
	}

	async function download(item: Entry) {
		if (!read || action.pending) return;
		const result = await action.run(async (ctx) => {
			const parts: Uint8Array<ArrayBuffer>[] = [];
			for (let offset = 0; offset < item.size; offset += CHUNK) {
				const { bytes } = await read.download({ id: item.id, offset }, ctx);
				parts.push(Uint8Array.from(atob(bytes), (ch) => ch.charCodeAt(0)));
			}
			return new Blob(parts, { type: "application/octet-stream" });
		});
		if (result.kind !== "done") return;
		const link = document.createElement("a");
		link.href = URL.createObjectURL(result.value);
		link.download = item.name;
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
	}

	return (
		<section className={styles.library}>
			<div className={styles.tools}>
				<div className={styles.tabs}>
					<button
						type="button"
						aria-pressed={!deleted}
						onClick={() => changeView(false)}
					>
						資料 {documents.length}
					</button>
					{manage && (
						<button
							type="button"
							aria-pressed={deleted}
							onClick={() => changeView(true)}
						>
							ごみ箱 {trash?.length ?? "…"}
						</button>
					)}
				</div>
				{manage && !deleted && (
					<button
						className={styles.primary}
						type="button"
						disabled={full || action.pending}
						onClick={() => {
							if (adding) closeForm();
							else {
								setAdding(true);
								setFolder(active);
							}
						}}
					>
						{adding ? (
							<>
								<CloseIcon />
								閉じる
							</>
						) : (
							<>
								<AddIcon />
								資料を登録
							</>
						)}
					</button>
				)}
			</div>
			{manage && full && (
				<p className={styles.note}>
					ごみ箱を含めて上限の {CAPACITY} 件に達しました。
				</p>
			)}
			{manage && adding && (
				<form
					className={styles.panel}
					onSubmit={(e) => {
						e.preventDefault();
						void upload();
					}}
				>
					<label>
						原本ファイル（10 MiB まで）
						<input
							type="file"
							required
							disabled={action.pending}
							onChange={(e) => setFile(e.target.files?.[0])}
						/>
					</label>
					<label>
						分類
						<input
							placeholder="例：会議資料"
							value={folder}
							maxLength={48}
							disabled={action.pending}
							onChange={(e) => setFolder(e.target.value)}
						/>
					</label>
					<button
						type="submit"
						className={styles.primary}
						disabled={!!badSize || !file || action.pending || full}
					>
						登録する {progress}
					</button>
					{badSize && (
						<span role="alert">
							空でない 10 MiB 以下のファイルを選択してください。
						</span>
					)}
				</form>
			)}
			<div className={styles.tools}>
				<label className={styles.search}>
					<SearchIcon />
					<input
						type="search"
						placeholder="ファイル名・分類・本文の冒頭を検索"
						aria-label="資料を検索"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</label>
				{folders.length > 0 && (
					<select
						aria-label="分類で絞り込む"
						value={active}
						onChange={(e) => setFilter(e.target.value)}
					>
						<option value="">すべての分類</option>
						{folders.map((label) => (
							<option key={label}>{label}</option>
						))}
					</select>
				)}
			</div>
			<ErrorLine text={action.error} />
			{deleted && !trash ? (
				<p>読み込み中…</p>
			) : rows.length === 0 ? (
				<div className={styles.empty}>
					<FolderIcon />
					<strong>
						{entries.length
							? "該当する資料はありません"
							: deleted
								? "ごみ箱は空です"
								: "まだ資料がありません"}
					</strong>
					{!entries.length && !deleted && manage && (
						<span>「資料を登録」から最初のファイルを追加できます。</span>
					)}
				</div>
			) : (
				<div className={styles.rows}>
					{rows.map((item) => (
						<article key={item.id} className={styles.item}>
							<div className={styles.info}>
								<h2>{item.name}</h2>
								{item.excerpt && <p>{item.excerpt}</p>}
								<div className={styles.meta}>
									<span>{item.folder || "未分類"}</span>
									{size(item.size)} ·{" "}
									{new Date(item.created).toLocaleDateString("ja-JP")}
								</div>
							</div>
							<div className={styles.commands}>
								{!deleted && read && item.excerpt && (
									<button
										type="button"
										disabled={action.pending}
										aria-expanded={preview?.id === item.id}
										onClick={() => showText(item)}
									>
										{preview?.id === item.id ? "閉じる" : "本文"}
									</button>
								)}
								{!deleted && read && (
									<button
										type="button"
										disabled={action.pending}
										onClick={() => download(item)}
									>
										<DownloadIcon />
										原本
									</button>
								)}
								{manage &&
									(deleted || item.id === confirm ? (
										<>
											{!deleted && (
												<button
													type="button"
													onClick={() => setConfirm(undefined)}
												>
													キャンセル
												</button>
											)}
											<button
												type="button"
												disabled={action.pending}
												className={deleted ? "" : styles.danger}
												onClick={async () => {
													const answer = await action.run((ctx) =>
														manage.setDeleted(
															{ id: item.id, deleted: !deleted },
															ctx,
														),
													);
													if (answer.kind === "done") {
														setConfirm(undefined);
														setPreview(undefined);
													}
												}}
											>
												{deleted ? (
													<>
														<UndoIcon />
														復元
													</>
												) : (
													"ごみ箱へ移動"
												)}
											</button>
										</>
									) : (
										<button
											type="button"
											aria-label={`${item.name} を削除`}
											onClick={() => setConfirm(item.id)}
										>
											<DeleteIcon />
										</button>
									))}
							</div>
							{!deleted && preview?.id === item.id && (
								<div className={styles.preview}>
									{item.size > CHUNK && (
										<span>
											冒頭のみ表示しています。全文は原本をダウンロードしてください。
										</span>
									)}
									<pre>{preview.text}</pre>
								</div>
							)}
						</article>
					))}
				</div>
			)}
		</section>
	);
}
