import { expect, test } from "bun:test";
import {
	changeTheme,
	revealPath,
	revealRadius,
	THEME_CHANGE_MS,
	type ThemeChangeHost,
	themeChangeStyle,
} from "./themeChange";

function fakeHost(withTransitions: boolean) {
	const log: string[] = [];
	const animations: { keyframes: unknown; options: unknown }[] = [];
	const timers: { run: () => void; ms: number }[] = [];
	const host: ThemeChangeHost = {
		root: {
			classList: { add: (n) => log.push(`+${n}`), remove: (n) => log.push(`-${n}`) },
			animate: ((keyframes: unknown, options: unknown) => {
				animations.push({ keyframes, options });
			}) as never,
		},
		startViewTransition: withTransitions
			? (update) => {
					log.push("transition");
					update();
					return { ready: Promise.resolve() };
				}
			: undefined,
		size: { width: 1000, height: 600 },
		later: (run, ms) => timers.push({ run, ms }),
	};
	return { host, log, animations, timers };
}

test("only full motion animates a theme change, by reveal where the web view can and by fade where not", () => {
	expect(themeChangeStyle("none", true)).toBe("instant");
	expect(themeChangeStyle("reduced", true)).toBe("instant");
	expect(themeChangeStyle("full", true)).toBe("reveal");
	expect(themeChangeStyle("full", false)).toBe("fade");
});

test("the reveal circle reaches the farthest corner", () => {
	expect(revealRadius({ x: 0, y: 0 }, 1000, 600)).toBeCloseTo(Math.hypot(1000, 600));
	expect(revealRadius({ x: 1000, y: 600 }, 1000, 600)).toBeCloseTo(Math.hypot(1000, 600));
	expect(revealRadius({ x: 500, y: 300 }, 1000, 600)).toBeCloseTo(Math.hypot(500, 300));
	expect(revealPath({ x: 10.4, y: 20.6 }, 1000, 600)[0]).toBe("circle(0px at 10px 21px)");
	expect(revealPath({ x: 10, y: 20 }, 1000, 600)[1]).toMatch(/^circle\(\d+px at 10px 20px\)$/);
});

test("an instant change just applies the theme", () => {
	const { host, log } = fakeHost(true);
	changeTheme(() => log.push("apply"), "instant", { x: 0, y: 0 }, host);
	expect(log).toEqual(["apply"]);
});

test("a fade turns the transition class on for the length of the fade", () => {
	const { host, log, timers } = fakeHost(false);
	changeTheme(() => log.push("apply"), "fade", { x: 0, y: 0 }, host);
	expect(log).toEqual(["+theme-fading", "apply"]);
	expect(timers).toHaveLength(1);
	expect(timers[0]?.ms).toBe(THEME_CHANGE_MS.fade);
	timers[0]?.run();
	expect(log).toEqual(["+theme-fading", "apply", "-theme-fading"]);
});

test("a reveal changes the theme inside the transition, then grows a circle from the button", async () => {
	const { host, log, animations } = fakeHost(true);
	changeTheme(() => log.push("apply"), "reveal", { x: 100, y: 50 }, host);
	expect(log).toEqual(["transition", "apply"]);
	await Promise.resolve();
	await Promise.resolve();
	expect(animations).toHaveLength(1);
	expect(animations[0]?.options).toMatchObject({
		duration: THEME_CHANGE_MS.reveal,
		pseudoElement: "::view-transition-new(root)",
	});
});

test("a reveal in a web view without View Transitions falls back to changing at once", () => {
	const { host, log } = fakeHost(false);
	changeTheme(() => log.push("apply"), "reveal", { x: 0, y: 0 }, host);
	expect(log).toEqual(["apply"]);
});
