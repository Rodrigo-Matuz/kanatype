import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { attachWindowDrag } from "./windowDrag";

function setup() {
	const window = new Window();
	const document = window.document;
	document.body.innerHTML =
		'<header id="area"><span id="empty">KanataType</span><button id="button">Kanji</button></header>';
	const area = document.getElementById("area") as unknown as HTMLElement;
	const calls: string[] = [];
	let clicks = 0;
	document.getElementById("button")?.addEventListener("click", () => {
		clicks += 1;
	});
	const detach = attachWindowDrag(area, {
		startDragging: async () => {
			calls.push("drag");
		},
		toggleMaximize: async () => {
			calls.push("maximize");
		},
	});
	const fire = (id: string, type: string, init: Record<string, number> = {}) =>
		document.getElementById(id)?.dispatchEvent(
			new window.MouseEvent(type, {
				bubbles: true,
				cancelable: true,
				button: 0,
				...init,
			}),
		);
	const press = (id: string, x = 10, y = 10) =>
		fire(id, "mousedown", { clientX: x, clientY: y, buttons: 1, detail: 1 });
	const move = (x: number, y: number) =>
		window.dispatchEvent(
			new window.MouseEvent("mousemove", { clientX: x, clientY: y, buttons: 1 }),
		);
	const release = (id: string) => {
		window.dispatchEvent(new window.MouseEvent("mouseup", { button: 0 }));
		fire(id, "click");
	};
	return { calls, clicks: () => clicks, press, move, release, fire, detach };
}

test("a plain click on a header button still clicks and never drags", () => {
	const ui = setup();
	ui.press("button");
	ui.move(12, 11); // a tiny jitter is not a drag
	ui.release("button");
	expect(ui.clicks()).toBe(1);
	expect(ui.calls).toEqual([]);
});

test("pressing a button and moving drags the window instead of clicking", () => {
	const ui = setup();
	ui.press("button");
	ui.move(30, 10);
	ui.release("button");
	expect(ui.calls).toEqual(["drag"]);
	expect(ui.clicks()).toBe(0);
	// The next real click works again.
	ui.press("button");
	ui.release("button");
	expect(ui.clicks()).toBe(1);
});

test("empty header space drags, and a double-click maximizes", () => {
	const ui = setup();
	ui.press("empty");
	ui.move(10, 40);
	expect(ui.calls).toEqual(["drag"]);
	ui.fire("empty", "mousedown", { clientX: 5, clientY: 5, buttons: 1, detail: 2 });
	expect(ui.calls).toEqual(["drag", "maximize"]);
	ui.fire("button", "mousedown", { clientX: 5, clientY: 5, buttons: 1, detail: 2 });
	expect(ui.calls).toEqual(["drag", "maximize"]);
});

test("moving without the button held, or after detaching, does nothing", () => {
	const ui = setup();
	ui.move(100, 100);
	ui.detach();
	ui.press("empty");
	ui.move(50, 50);
	expect(ui.calls).toEqual([]);
});
