import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { emptyProgress } from "@/lib/adaptive/model";
import type { JapaneseItem } from "@/types";
import { type PracticeSession, usePracticeSession } from "./usePracticeSession";
import type { ProgressTracker } from "./useProgress";

const globalsToSwap = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
] as const;

/** A tracker that records what the session tells it, in order. */
function fakeTracker() {
	const calls: string[] = [];
	const tracker: ProgressTracker = {
		progress: () => emptyProgress(),
		begin: (item: JapaneseItem) =>
			void calls.push(`begin:${item.type === "kanji" ? item.kanji : item.kana}`),
		wrong: (answer) => void calls.push(`wrong:${answer}`),
		hint: () => void calls.push("hint"),
		end: (outcome, format) => void calls.push(`end:${outcome}:${format}`),
		reset: () => void calls.push("reset"),
	};
	return { tracker, calls };
}

async function mount(onPractice = true) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = globalsToSwap.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/" });
	Object.assign(globalThis, {
		window,
		document: window.document,
		navigator: window.navigator,
		localStorage: window.localStorage,
		HTMLElement: window.HTMLElement,
		Node: window.Node,
		Event: window.Event,
		IS_REACT_ACT_ENVIRONMENT: true,
	});
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	const { tracker, calls } = fakeTracker();
	const latest: { session: PracticeSession | null } = { session: null };
	function Harness({ active }: { active: boolean }) {
		latest.session = usePracticeSession(tracker, active);
		return null;
	}
	const render = (active: boolean) =>
		act(async () => {
			root.render(
				<LanguageProvider>
					<Harness active={active} />
				</LanguageProvider>,
			);
		});
	await render(onPractice);
	const session = () => {
		if (!latest.session) throw new Error("not mounted");
		return latest.session;
	};
	const wait = (ms: number) =>
		act(async () => {
			await new Promise((resolve) => setTimeout(resolve, ms));
		});
	const cleanup = async () => {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	};
	return { session, calls, render, wait, cleanup, act };
}

const glyph = (item: JapaneseItem) => (item.type === "kanji" ? item.kanji : item.kana);

test("two correct answers in one tick are credited once, then the prompt advances once", async () => {
	const ui = await mount();
	try {
		const first = glyph(ui.session().item);
		await ui.act(async () => {
			ui.session().onCorrect();
			ui.session().onCorrect();
		});
		expect(ui.session().completed).toBe(1);
		expect(glyph(ui.session().item)).toBe(first);
		expect(ui.calls.filter((call) => call.startsWith("end:"))).toEqual(["end:correct:type"]);
		await ui.wait(650);
		expect(glyph(ui.session().item)).not.toBe(first);
		expect(ui.session().completed).toBe(1);
	} finally {
		await ui.cleanup();
	}
});

test("skipping a credited answer moves on once and the old timer does not move on again", async () => {
	const ui = await mount();
	try {
		await ui.act(async () => ui.session().onCorrect());
		await ui.act(async () => ui.session().onSkip());
		const afterSkip = glyph(ui.session().item);
		expect(ui.session().streak).toBe(1);
		await ui.wait(700);
		expect(glyph(ui.session().item)).toBe(afterSkip);
	} finally {
		await ui.cleanup();
	}
});

test("leaving the practice page drops a credited answer and keeps the count", async () => {
	const ui = await mount();
	try {
		const first = glyph(ui.session().item);
		await ui.act(async () => ui.session().onCorrect());
		await ui.render(false);
		await ui.render(true);
		expect(glyph(ui.session().item)).not.toBe(first);
		expect(ui.session().completed).toBe(1);
		await ui.wait(650);
		expect(ui.session().completed).toBe(1);
	} finally {
		await ui.cleanup();
	}
});

test("the tracker hears about each prompt, wrong answer, hint and result in order", async () => {
	const ui = await mount();
	try {
		const first = glyph(ui.session().item);
		await ui.act(async () => ui.session().onWrong("zzz"));
		await ui.act(async () => ui.session().onHint());
		await ui.act(async () => ui.session().onSkip());
		expect(ui.calls.slice(0, 4)).toEqual([
			`begin:${first}`,
			"wrong:zzz",
			"hint",
			"end:skipped:type",
		]);
		expect(ui.calls[4]).toMatch(/^begin:/);
		expect(ui.session().streak).toBe(0);
	} finally {
		await ui.cleanup();
	}
});

test("toggling scripts keeps at least one, and the activity snapshot follows", async () => {
	const ui = await mount();
	try {
		await ui.act(async () => ui.session().toggleScript("hiragana"));
		expect(ui.session().scripts).toEqual(["hiragana"]);
		await ui.act(async () => ui.session().toggleScript("katakana"));
		expect(ui.session().scripts).toEqual(["hiragana", "katakana"]);
		expect(ui.session().activity.scripts).toEqual(["hiragana", "katakana"]);
		await ui.act(async () => ui.session().selectAllScripts());
		expect(ui.session().scripts).toEqual(["hiragana", "katakana", "kanji"]);
	} finally {
		await ui.cleanup();
	}
});
