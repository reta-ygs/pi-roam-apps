import {
	DefaultApp,
	defineFacet,
	matchesWords,
	Translations,
} from "@earendil-works/pi-roam/v1";
import { HomeApp } from "@earendil-works/pi-roam/v1/home";
import {
	type AppProps,
	Apps,
	AppsIcon,
	appView,
	CheckIcon,
	ChevronRightIcon,
	ErrorLine,
	homePath,
	SearchIcon,
	useAction,
	useHeld,
	useLinkHref,
	useLinks,
	useMe,
	useMessages,
	useMessageText,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { LauncherApp, messages } from "./contract.ts";
import styles from "./home.module.css";

export default defineFacet((_host, self) => {
	appView(self, {
		id: LauncherApp,
		title: messages.message("title"),
		icon: AppsIcon,
		component: Launcher,
	});
	self.contribute(Translations, messages.translations);
});

function Launcher({ path, focus }: AppProps) {
	const apps = useRegistry(Apps);
	const { t } = useMessages(messages);
	const text = useMessageText();
	const links = useLinks();
	const href = useLinkHref();
	const [query, setQuery] = useState("");
	const place = path.at(-1);
	const target =
		focus ??
		(place && { kind: "workspace" as const, workspace: place.workspace });
	const listed = Array.from(
		apps?.byId.values() ?? [],
		({ value }) => value,
	).filter((app) => app.listed && app.id !== LauncherApp);
	const searchable = listed.length > 6;
	const shown =
		searchable && query.trim()
			? listed.filter((app) => matchesWords(text(app.title), query.trim()))
			: listed;

	return (
		<div className={styles.page} data-launcher="">
			<section className={styles.content}>
				<header className={styles.header}>
					<div>
						<div className={styles.brand}>
							<span aria-hidden="true" className={styles.mark}>
								<i />
								<i />
								<i />
								<i />
							</span>
							{place?.name ?? "Pi Roam"}
						</div>
						<h1>{t("title")}</h1>
					</div>
					{searchable && (
						<label className={styles.search}>
							<SearchIcon />
							<input
								type="search"
								aria-label={t("search")}
								placeholder={t("search")}
								value={query}
								onChange={(e) => setQuery(e.target.value)}
							/>
						</label>
					)}
				</header>
				<nav className={styles.grid} aria-label={t("title")}>
					{shown.map(({ id, title, icon: Icon }) => {
						const url = target
							? links.href(target, { kind: "app", app: id })
							: href(homePath([], id));
						return (
							<a className={styles.tile} data-launch={id} key={id} href={url}>
								<span className={styles.icon} aria-hidden="true">
									<Icon />
								</span>
								<span className={styles.name}>{text(title)}</span>
								<span className={styles.arrow} aria-hidden="true">
									<ChevronRightIcon />
								</span>
							</a>
						);
					})}
				</nav>
				{apps && shown.length === 0 && (
					<p role="status">{t(listed.length ? "noResults" : "empty")}</p>
				)}
				<StartChoice
					homeAvailable={apps?.byId.get(HomeApp)?.value.listed === true}
				/>
			</section>
		</div>
	);
}

function StartChoice({ homeAvailable }: { homeAvailable: boolean }) {
	const { t } = useMessages(messages);
	const me = useMe();
	const owner = me?.kind === "person" && me.owner;
	const hold = useHeld(DefaultApp, owner ? {} : undefined, ["app"]);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const setter = held?.can.set;
	const action = useAction(setter);
	const selected = held?.data.app === LauncherApp;
	if (!owner) return null;
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (!setter) return null;
	return (
		<footer className={styles.footer}>
			<span role="status">
				{selected ? (
					<>
						<CheckIcon />
						{t("current")}
					</>
				) : (
					t("audience")
				)}
			</span>
			{(!selected || homeAvailable) && (
				<button
					type="button"
					disabled={action.pending}
					onClick={() =>
						action.run((ctx) =>
							setter.setApp({ app: selected ? HomeApp : LauncherApp }, ctx),
						)
					}
				>
					{t(selected ? "restore" : "start")}
				</button>
			)}
			<ErrorLine text={action.error} />
		</footer>
	);
}
