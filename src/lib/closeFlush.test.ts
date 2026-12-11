import { afterEach, expect, test } from "bun:test";
import { onBeforeClose, runBeforeClose } from "./closeFlush";

const undo: (() => void)[] = [];
afterEach(() => {
	for (const stop of undo.splice(0)) stop();
});
const add = (task: () => Promise<void> | void) => {
	undo.push(onBeforeClose(task));
};

test("closing waits for every task to finish", async () => {
	const done: string[] = [];
	add(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
		done.push("slow");
	});
	add(() => {
		done.push("fast");
	});
	await runBeforeClose();
	expect(done.sort()).toEqual(["fast", "slow"]);
});

test("a task that fails does not stop the others or the close", async () => {
	let ran = false;
	add(() => {
		throw new Error("disk full");
	});
	add(async () => {
		await Promise.reject(new Error("later"));
	});
	add(() => {
		ran = true;
	});
	await runBeforeClose();
	expect(ran).toBe(true);
});

test("a task that hangs cannot keep the window open for more than the limit", async () => {
	add(() => new Promise<void>(() => {}));
	const started = performance.now();
	await runBeforeClose(60);
	const took = performance.now() - started;
	expect(took).toBeGreaterThanOrEqual(50);
	expect(took).toBeLessThan(1000);
});

test("an unregistered task is not run", async () => {
	let ran = false;
	const stop = onBeforeClose(() => {
		ran = true;
	});
	stop();
	await runBeforeClose();
	expect(ran).toBe(false);
});
