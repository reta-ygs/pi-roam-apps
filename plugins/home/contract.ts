import { launcher } from "./plugin.ts";

export const LauncherApp = launcher.app("app");

export const messages = launcher.messages({
	en: {
		title: "App Library",
		search: "Search apps",
		empty: "No other apps are listed.",
		noResults: "No matching apps.",
		start: "Set as start app",
		audience: "For everyone on this Pi",
		current: "This Pi opens here",
		restore: "Restore Home",
	},
	ja: {
		title: "アプリ一覧",
		search: "アプリを検索",
		empty: "表示できるアプリはありません。",
		noResults: "一致するアプリはありません。",
		start: "起動アプリに設定",
		audience: "この Pi の全ユーザーに適用",
		current: "この Pi の起動画面です",
		restore: "標準ホームに戻す",
	},
});
