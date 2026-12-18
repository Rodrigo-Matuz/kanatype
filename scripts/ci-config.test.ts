import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

// Guards for the workflow hygiene of audit task 035. They read the repository's own CI files, so a
// change that drops a timeout, lets the Rust version drift or skips the Gradle wrapper check fails
// `bun test` instead of surfacing in a release.

type Step = { name?: string; uses?: string; run?: string; with?: Record<string, unknown> };
type Job = { "timeout-minutes"?: number; steps?: Step[] };
type Workflow = { jobs: Record<string, Job> };

const root = new URL("../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const workflows = readdirSync(new URL(".github/workflows/", root))
	.filter((name) => name.endsWith(".yml"))
	.map((name) => [name, Bun.YAML.parse(read(`.github/workflows/${name}`)) as Workflow] as const);
const jobs = workflows.flatMap(([file, workflow]) =>
	Object.entries(workflow.jobs).map(([name, job]) => ({ file, name, job })),
);

test("there are workflows, and every job in them has a timeout", () => {
	expect(jobs.length).toBeGreaterThanOrEqual(12);
	for (const { file, name, job } of jobs) {
		const minutes = job["timeout-minutes"];
		expect(typeof minutes, `${file} ${name} needs timeout-minutes`).toBe("number");
		expect(minutes as number, `${file} ${name}`).toBeGreaterThan(0);
		expect(minutes as number, `${file} ${name} should not wait for hours`).toBeLessThanOrEqual(
			90,
		);
	}
});

test("every Rust job installs the exact version pinned in src-tauri/rust-toolchain.toml", () => {
	const channel = /^channel = "([^"]+)"/m.exec(read("src-tauri/rust-toolchain.toml"))?.[1];
	expect(channel).toMatch(/^\d+\.\d+\.\d+$/);
	let installs = 0;
	for (const { file, name, job } of jobs) {
		for (const step of job.steps ?? []) {
			if (!step.uses?.startsWith("dtolnay/rust-toolchain@")) continue;
			installs++;
			expect(step.with?.toolchain, `${file} ${name}`).toBe(channel);
		}
	}
	expect(installs).toBeGreaterThanOrEqual(6);
});

test("a job that runs Gradle validates the committed wrapper first", () => {
	let androidJobs = 0;
	for (const { file, name, job } of jobs) {
		const steps = job.steps ?? [];
		const build = steps.findIndex((step) => step.run?.includes("tauri android build"));
		if (build < 0) continue;
		androidJobs++;
		const validation = steps.findIndex((step) =>
			step.uses?.startsWith("gradle/actions/wrapper-validation@"),
		);
		expect(validation, `${file} ${name} validates the Gradle wrapper`).toBeGreaterThanOrEqual(
			0,
		);
		expect(validation, `${file} ${name} validates before it builds`).toBeLessThan(build);
		expect(steps[validation].uses, "pinned to a full commit").toMatch(/@[0-9a-f]{40}$/);
	}
	expect(androidJobs).toBe(2);
});

test("the keystore is removed even when the build fails", () => {
	const release = workflows.find(([file]) => file === "release.yml")?.[1];
	const step = release?.jobs.android.steps?.find((candidate) =>
		candidate.run?.includes("ANDROID_KEYSTORE_PATH"),
	);
	const script = step?.run ?? "";
	const trap = script.indexOf("trap 'rm -f \"$ANDROID_KEYSTORE_PATH\"' EXIT");
	expect(trap).toBeGreaterThan(-1);
	// Set before the key is written, so there is no moment when the file exists without a cleanup.
	expect(trap).toBeLessThan(script.indexOf("base64 -d"));
});
