import type { LearningExport } from "./learningStore";

/**
 * Whether `saveExport` wrote the file or the learner closed the save dialog without choosing one.
 */
export type SaveResult = "saved" | "cancelled";

/** `kanatype-history-2026-12-10.json`, from the local date. */
export function exportFileName(at: number): string {
	const date = new Date(at);
	const pad = (value: number) => String(value).padStart(2, "0");
	return `kanatype-history-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

/** The versioned JSON the file contains. */
export function serializeExport(data: LearningExport): string {
	return `${JSON.stringify(data, null, 2)}\n`;
}

type Dialog = {
	save(options: {
		defaultPath: string;
		filters: { name: string; extensions: string[] }[];
	}): Promise<string | null>;
};
type Files = { writeTextFile(path: string, contents: string): Promise<void> };

/**
 * Asks where to save (the system save dialog) and writes the export there. The dialog plugin
 * allows exactly the chosen file for writing, so the app has no wider file access. Lazy-loaded:
 * the browser build never touches the native plugins.
 */
export async function saveExport(
	data: LearningExport,
	deps: { dialog?: Dialog; files?: Files } = {},
): Promise<SaveResult> {
	const dialog = deps.dialog ?? (await import("@tauri-apps/plugin-dialog"));
	const path = await dialog.save({
		defaultPath: exportFileName(data.exportedAt),
		filters: [{ name: "JSON", extensions: ["json"] }],
	});
	if (!path) return "cancelled";
	const files = deps.files ?? (await import("@tauri-apps/plugin-fs"));
	await files.writeTextFile(path, serializeExport(data));
	return "saved";
}
