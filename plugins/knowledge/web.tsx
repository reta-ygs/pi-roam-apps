import {
	defineFacet,
	type IdOf,
	idOf,
	mayMake,
	PI_WORKSPACE,
	Translations,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	type AppProps,
	appView,
	ErrorLine,
	MenuBookIcon,
	NotAvailable,
	type ThingViewProps,
	thingPage,
	useAction,
	useMakeIn,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { App, Library, LibraryView, messages } from "./contract.ts";
import { Documents } from "./documents.tsx";
import styles from "./knowledge.module.css";

export default defineFacet((_host, self) => {
	appView(self, {
		id: App,
		title: messages.message("app"),
		icon: MenuBookIcon,
		component: KnowledgeApp,
	});
	thingPage(self, Library, {
		title: messages.message("library"),
		icon: MenuBookIcon,
		views: [
			{
				id: LibraryView,
				title: messages.message("app"),
				area: "main",
				read: ["documents"],
				component: ({
					held,
				}: ThingViewProps<typeof Library, ["documents"]>) => (
					<div className={styles.page}>
						<Documents held={held} />
					</div>
				),
			},
		],
	});
	self.contribute(Translations, messages.translations);
});

function KnowledgeApp({ path, root, focus }: AppProps) {
	const place = path.at(-1);
	const workspace = place?.workspace ?? root ?? PI_WORKSPACE;
	return (
		<div className={styles.page}>
			<section className={styles.layout}>
				<div className={styles.location}>
					<MenuBookIcon />
					{place?.name ?? "Pi"} / ナレッジ
				</div>
				<Libraries
					key={workspace}
					workspace={workspace}
					focus={focus?.kind === "thing" ? focus.thing : undefined}
				/>
			</section>
		</div>
	);
}

function Libraries({
	workspace,
	focus,
}: {
	workspace: WorkspaceId;
	focus?: string;
}) {
	const listed = useThings(workspace, { kind: Library, from: "here" });
	const place = useWorkspace(workspace, ["makes"]);
	const make = useMakeIn();
	const action = useAction();
	const [selected, select] = useState<string>();
	const [creating, setCreating] = useState(false);
	const [name, setName] = useState("資料庫");
	const allowed =
		place.kind === "ready" && mayMake(place.held.data.makes, Library);
	if (listed.kind === "loading") return <p>読み込み中…</p>;
	if (listed.kind === "failed") return <ErrorLine text={listed.error} />;
	if (listed.kind === "unavailable") return <NotAvailable />;
	const libraries = listed.rows.filter((row) => !row.hidden && row.available);
	const current =
		libraries.find((row) => row.thing === (selected ?? focus)) ?? libraries[0];
	const id = current && idOf(Library, current);
	return (
		<>
			<header className={styles.heading}>
				{libraries.length > 1 ? (
					<select
						aria-label="資料庫を選択"
						value={id}
						onChange={(e) => select(e.target.value)}
					>
						{libraries.map((row) => (
							<option key={row.thing} value={row.thing}>
								{row.name}
							</option>
						))}
					</select>
				) : (
					<h1>{current?.name ?? "ナレッジ"}</h1>
				)}
				{allowed && id && (
					<button type="button" onClick={() => setCreating(!creating)}>
						<AddIcon />
						資料庫を作成
					</button>
				)}
			</header>
			{place.kind === "failed" && <ErrorLine text={place.error} />}
			{!id && (
				<p className={styles.note}>
					{allowed
						? "このワークスペースに資料庫を作成します。閲覧・管理の権限は Roam の設定から変更できます。"
						: "ここに表示できる資料庫はありません。"}
				</p>
			)}
			{allowed && (!id || creating) && (
				<form
					className={styles.panel}
					onSubmit={async (e) => {
						e.preventDefault();
						const result = await action.run((ctx) =>
							make(workspace, Library, { name: name.trim(), input: {} }, ctx),
						);
						if (result.kind === "done") {
							select(result.value.thing);
							setCreating(false);
							setName("");
						}
					}}
				>
					<input
						aria-label="資料庫名"
						placeholder="資料庫名"
						maxLength={64}
						value={name}
						onChange={(e) => setName(e.target.value)}
					/>
					<button
						type="submit"
						className={styles.primary}
						disabled={action.pending || !name.trim()}
					>
						作成する
					</button>
				</form>
			)}
			<ErrorLine text={action.error} />
			{id && <LibraryContents workspace={workspace} id={id} key={id} />}
		</>
	);
}

function LibraryContents({
	workspace,
	id,
}: {
	workspace: WorkspaceId;
	id: IdOf<typeof Library>;
}) {
	const view = useThing(Library, workspace, id, ["documents"]);
	switch (view.kind) {
		case "loading":
			return <p>読み込み中…</p>;
		case "unavailable":
			return <NotAvailable />;
		case "failed":
			return <ErrorLine text={view.error} />;
		case "ready":
			return <Documents held={view.held} />;
	}
}
