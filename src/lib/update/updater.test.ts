import { expect, test } from "bun:test";
import {
	actionFor,
	type Candidate,
	checkTarget,
	createUpdater,
	type InstallKind,
	markAnnounced,
	shouldAnnounce,
	type UpdateAdapter,
} from "./updater";

const candidate: Candidate = { version: "1.5.0", currentVersion: "1.4.0", notes: "## New" };

function fakeAdapter(kind: InstallKind, overrides: Partial<UpdateAdapter> = {}) {
	const calls: string[] = [];
	const adapter: UpdateAdapter = {
		installKind: async () => kind,
		check: async (target) => {
			calls.push(`check ${target}`);
			return candidate;
		},
		install: async (onProgress) => {
			calls.push("install");
			onProgress(0.5);
			onProgress(null);
		},
		...overrides,
	};
	return { adapter, calls };
}

test("each install kind gets its own action and feed entry", () => {
	expect(actionFor("nsis")).toBe("install");
	expect(actionFor("appimage")).toBe("install");
	expect(actionFor("appimage-readonly")).toBe("manual");
	expect(actionFor("nix")).toBe("nix");
	expect(actionFor("deb")).toBe("package");
	expect(actionFor("msi")).toBe("reinstall");
	expect(actionFor("unknown")).toBe("manual");
	expect(checkTarget("msi")).toBe("windows-x86_64-nsis");
	expect(checkTarget("nix")).toBe("linux-x86_64-appimage");
	expect(checkTarget("unknown")).toBeNull();
});

test("Nix and apt installs get a notice and can never install", async () => {
	for (const kind of ["nix", "deb", "msi"] as const) {
		const { adapter, calls } = fakeAdapter(kind);
		const updater = createUpdater(adapter);
		await updater.check();
		expect(updater.state()).toMatchObject({ status: "available", candidate });
		await updater.install();
		expect(calls).not.toContain("install");
	}
});

test("an owned install flushes progress first, then installs on request", async () => {
	const { adapter, calls } = fakeAdapter("nsis");
	const updater = createUpdater(adapter, () => {
		calls.push("flush");
	});
	const seen: string[] = [];
	updater.subscribe(() => seen.push(updater.state().status));
	await Promise.all([updater.check(), updater.check()]);
	expect(calls).toEqual(["check windows-x86_64-nsis"]); // concurrent checks share one
	expect(calls).not.toContain("install"); // checking never installs
	await updater.install();
	expect(calls).toEqual(["check windows-x86_64-nsis", "flush", "install"]);
	expect(seen).toEqual([
		"checking",
		"available",
		"downloading",
		"downloading",
		"downloading",
		"installing",
	]);
});

test('a failed check is its own state, not "up to date", and an install failure is recoverable', async () => {
	const offline = createUpdater(
		fakeAdapter("appimage", { check: () => Promise.reject(new Error("offline")) }).adapter,
	);
	// A failed check never claims the app is up to date; it ends as its own state, and shows nothing at start.
	expect((await offline.check()).status).toBe("unreachable");

	let attempts = 0;
	const { adapter } = fakeAdapter("appimage", {
		install: async () => {
			attempts += 1;
			if (attempts === 1) throw new Error("signature");
		},
	});
	const updater = createUpdater(adapter);
	await updater.check();
	await updater.install();
	expect(updater.state().status).toBe("failed");
	await updater.install();
	expect(updater.state().status).toBe("installing");
	expect((await createUpdater(fakeAdapter("unknown").adapter).check()).status).toBe(
		"unsupported",
	);
});

test("the startup notice is announced once per version", () => {
	const store = new Map<string, string>();
	const storage = {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	};
	expect(shouldAnnounce("1.5.0", storage)).toBe(true);
	markAnnounced("1.5.0", storage);
	expect(shouldAnnounce("1.5.0", storage)).toBe(false);
	expect(shouldAnnounce("1.6.0", storage)).toBe(true);
});
