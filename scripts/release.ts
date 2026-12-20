/**
 * Release helpers used by .github/workflows:
 *   bun scripts/release.ts notes            prints RELEASE.md without empty sections
 *   bun scripts/release.ts feed <tag>       builds latest.json (desktop) and mobile.json (Android)
 *                                           from the release's assets and body, and uploads them
 *   bun scripts/release.ts version <x.y.z>  sets the version in every manifest
 *
 * The feed is generated once all platform builds have uploaded, instead of by each tauri-action
 * job, whose concurrent writes to latest.json race.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * The `owner/name` of the GitHub repository, passed to `gh --repo` and used in the download URLs
 * of the update feeds.
 */
export const REPOSITORY = "Rodrigo-Matuz/kanatype";
/** The only `##` section headings `RELEASE.md` may have (`notesProblems` rejects any other). */
export const SECTIONS = ["New", "Changed", "Fixes"] as const;

/** Drops sections without any list item, so a release can use only the ones it needs. */
export function cleanNotes(markdown: string): string {
	const parts = markdown.replace(/\r\n/g, "\n").split(/^(?=## )/m);
	const kept = parts.filter((part) => !part.startsWith("## ") || /^\s*[-*] \S/m.test(part));
	return `${kept.join("").trim()}\n`;
}

/** Problems that must stop a release: unknown sections, a version heading, or no items. */
export function notesProblems(markdown: string): string[] {
	const problems: string[] = [];
	const sections = [...markdown.matchAll(/^## (.+?)\s*$/gm)].map((match) => match[1]);
	const unknown = sections.filter((name) => !(SECTIONS as readonly string[]).includes(name));
	if (unknown.length) problems.push(`unknown sections: ${unknown.join(", ")}`);
	if (/^# /m.test(markdown))
		problems.push("remove the # heading: the release title is the version");
	if (!/^\s*[-*] \S/m.test(cleanNotes(markdown))) problems.push("add at least one item");
	return problems;
}

type Asset = { name: string; signature: string };

/** The static Tauri feed: an exact NSIS key, a generic Windows alias, and the AppImage. */
export function buildFeed(tag: string, notes: string, pubDate: string, assets: Asset[]) {
	const find = (suffix: string) => {
		const matches = assets.filter((asset) => asset.name.endsWith(suffix));
		if (matches.length !== 1) {
			throw new Error(`Expected one *${suffix} with a .sig, found ${matches.length}`);
		}
		return {
			url: `https://github.com/${REPOSITORY}/releases/download/${tag}/${encodeURIComponent(matches[0].name)}`,
			signature: matches[0].signature.trim(),
		};
	};
	const nsis = find("-setup.exe");
	return {
		version: tag.replace(/^v/, ""),
		notes,
		pub_date: pubDate,
		platforms: {
			"windows-x86_64-nsis": nsis,
			"windows-x86_64": nsis,
			"linux-x86_64-appimage": find(".AppImage"),
		},
	};
}

/** Android feed (src/lib/update/android.ts): the APK's URL, size, SHA-256 and signature. */
export function buildMobileFeed(
	tag: string,
	notes: string,
	pubDate: string,
	apk: { name: string; signature: string; size: number; sha256: string },
) {
	if (!/_arm64\.apk$/.test(apk.name)) throw new Error(`Unexpected APK name: ${apk.name}`);
	return {
		version: tag.replace(/^v/, ""),
		notes,
		pub_date: pubDate,
		android: {
			url: `https://github.com/${REPOSITORY}/releases/download/${tag}/${encodeURIComponent(apk.name)}`,
			size: apk.size,
			sha256: apk.sha256,
			signature: apk.signature.trim(),
		},
	};
}

/**
 * Writes `version` into `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and
 * the `kanatype` entry of `src-tauri/Cargo.lock`, under `root`. Throws if `version` is not
 * `x.y.z` or if a file has no version to replace (a file that already has it is fine). Files
 * edited before a failure stay edited.
 */
export function setVersion(version: string, root = process.cwd()) {
	if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Not a version: ${version}`);
	const edit = (path: string, pattern: RegExp, replacement: string) => {
		const file = join(root, path);
		const before = readFileSync(file, "utf8");
		const after = before.replace(pattern, replacement);
		if (after === before && !before.includes(replacement)) {
			throw new Error(`No version found in ${path}`);
		}
		writeFileSync(file, after);
	};
	edit("package.json", /("version":\s*")[^"]+(")/, `$1${version}$2`);
	edit("src-tauri/tauri.conf.json", /("version":\s*")[^"]+(")/, `$1${version}$2`);
	edit("src-tauri/Cargo.toml", /^(version = ")[^"]+(")/m, `$1${version}$2`);
	edit("src-tauri/Cargo.lock", /(name = "kanatype"\r?\nversion = ")[^"]+(")/, `$1${version}$2`);
}

/**
 * Runs `gh <args> --repo REPOSITORY` and returns what it printed; its error output goes straight
 * to the console. Throws when `gh` exits with a non-zero status.
 */
async function gh(...args: string[]): Promise<string> {
	const process = Bun.spawn(["gh", ...args, "--repo", REPOSITORY], {
		stdout: "pipe",
		stderr: "inherit",
	});
	const output = await new Response(process.stdout).text();
	if ((await process.exited) !== 0) throw new Error(`gh ${args[0]} ${args[1]} failed`);
	return output;
}

/** `run` is `gh`; a test passes a stand-in. */
export async function publishFeed(tag: string, run: typeof gh = gh) {
	const release = JSON.parse(
		await run("release", "view", tag, "--json", "body,publishedAt,createdAt"),
	);
	const dir = mkdtempSync(join(tmpdir(), "kanatype-feed-"));
	await run("release", "download", tag, "--pattern", "*.sig", "--pattern", "*.apk", "--dir", dir);
	const assets = readdirSync(dir)
		.filter((file) => file.endsWith(".sig"))
		.map((sig) => ({
			name: sig.replace(/\.sig$/, ""),
			signature: readFileSync(join(dir, sig), "utf8"),
		}));
	const feed = buildFeed(
		tag,
		release.body ?? "",
		release.publishedAt || release.createdAt,
		assets,
	);
	const path = join(dir, "latest.json");
	writeFileSync(path, `${JSON.stringify(feed, null, 2)}\n`);
	const apkName = readdirSync(dir).find((file) => file.endsWith("_arm64.apk"));
	if (!apkName) throw new Error("No *_arm64.apk on the release");
	const apkBytes = readFileSync(join(dir, apkName));
	const mobile = buildMobileFeed(tag, release.body ?? "", feed.pub_date, {
		name: apkName,
		signature: readFileSync(join(dir, `${apkName}.sig`), "utf8"),
		size: apkBytes.length,
		sha256: createHash("sha256").update(apkBytes).digest("hex"),
	});
	const mobilePath = join(dir, "mobile.json");
	writeFileSync(mobilePath, `${JSON.stringify(mobile, null, 2)}\n`);
	await run("release", "upload", tag, path, mobilePath, "--clobber");
	console.log(`Uploaded latest.json and mobile.json for ${feed.version}`);
}

if (import.meta.main) {
	const [command, argument] = process.argv.slice(2);
	if (command === "notes") {
		const notes = readFileSync("RELEASE.md", "utf8");
		const problems = notesProblems(notes);
		if (problems.length) throw new Error(`RELEASE.md: ${problems.join("; ")}`);
		process.stdout.write(cleanNotes(notes));
	} else if (command === "feed" && argument) {
		await publishFeed(argument);
	} else if (command === "version" && argument) {
		setVersion(argument);
		console.log(`Version set to ${argument}`);
	} else {
		throw new Error("Usage: bun scripts/release.ts notes | feed <tag> | version <x.y.z>");
	}
}
