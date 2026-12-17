import { expect, test } from "bun:test";
import { landOn, waitFor } from "./landOn";

/** An element whose top moves through `tops`, one value per frame, then holds the last one. */
function fakeElement(tops: number[]) {
	let reads = 0;
	const calls: ScrollIntoViewOptions[] = [];
	const el = {
		ownerDocument: { defaultView: null },
		scrollIntoView: (options: ScrollIntoViewOptions) => calls.push(options),
		getBoundingClientRect: () => ({ top: tops[Math.min(reads++, tops.length - 1)] }),
	};
	return { el: el as unknown as HTMLElement, calls, reads: () => reads };
}

test("landing scrolls the element to the middle and waits until it has stopped moving", async () => {
	const { el, calls, reads } = fakeElement([
		400, 300, 200, 120, 90, 80, 80, 80, 80, 80, 80, 80, 80,
	]);
	await landOn(el, true);
	expect(calls).toEqual([{ behavior: "smooth", block: "center" }]);
	// It kept looking while the element moved: every position above was read, not just the first.
	expect(reads()).toBeGreaterThan(8);
});

test("without smooth scrolling it jumps and does not wait", async () => {
	const { el, calls, reads } = fakeElement([400, 100]);
	await landOn(el, false);
	expect(calls).toEqual([{ behavior: "auto", block: "center" }]);
	expect(reads()).toBe(0);
});

test("it gives up waiting for an element that never settles", async () => {
	let top = 0;
	const el = {
		ownerDocument: { defaultView: null },
		scrollIntoView: () => {},
		getBoundingClientRect: () => {
			top += 10;
			return { top };
		},
	} as unknown as HTMLElement;
	const started = Date.now();
	await landOn(el, true);
	expect(Date.now() - started).toBeLessThan(2500);
});

test("waitFor finds an element that appears a little later, and gives up on one that does not", async () => {
	let present = false;
	setTimeout(() => {
		present = true;
	}, 50);
	const doc = { defaultView: null } as unknown as Document;
	const marker = {} as Element;
	expect(await waitFor(() => (present ? marker : null), doc, 1000)).toBe(marker);
	expect(await waitFor(() => null, doc, 80)).toBeNull();
});
