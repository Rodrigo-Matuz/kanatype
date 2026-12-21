import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { promptKey } from "@/lib/adaptive/keys";
import { emptyProgress, newStats, type Progress } from "@/lib/adaptive/model";
import { promptText } from "@/lib/practice/prompt";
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

/** Runs the hook inside a component, and hands the session to `latest`. */
function Harness({
	active,
	tracker,
	latest,
}: {
	active: boolean;
	tracker: ProgressTracker;
	latest: { session: PracticeSession | null };
}) {
	latest.session = usePracticeSession(tracker, active);
	return null;
}

/** A tracker that records what the session tells it, in order. */
function fakeTracker(progress: () => Progress = () => emptyProgress()) {
	const calls: string[] = [];
	const tracker: ProgressTracker = {
		progress,
		begin: (item: JapaneseItem) => void calls.push(`begin:${promptText(item)}`),
		wrong: (answer) => void calls.push(`wrong:${answer}`),
		hint: () => void calls.push("hint"),
		end: (outcome, format) => void calls.push(`end:${outcome}:${format}`),
		reset: () => void calls.push("reset"),
	};
	return { tracker, calls };
}

async function mount(onPractice = true, progress?: () => Progress) {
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
	const { tracker, calls } = fakeTracker(progress);
	const latest: { session: PracticeSession | null } = { session: null };
	const render = (active: boolean) =>
		act(async () => {
			root.render(
				<LanguageProvider>
					<Harness active={active} tracker={tracker} latest={latest} />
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

const glyph = (item: JapaneseItem) => promptText(item);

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

test("aggressive practice can show the same prompt twice in a row, and the tracker hears about both", async () => {
	const realRandom = Math.random;
	Math.random = () => 0;
	let shownItem: JapaneseItem | null = null;
	// Whatever is on screen is owed: missed and due now.
	const owed = (): Progress => {
		const progress = emptyProgress();
		if (shownItem)
			progress.prompts[promptKey(shownItem)] = { ...newStats(), dueAt: 0, lapses: 1 };
		return progress;
	};
	const view = await mount(true, owed);
	try {
		globalThis.localStorage.setItem("kanatype-adaptive", "aggressive");
		const first = view.session().item;
		shownItem = first;
		const questionKey = view.session().questionKey;
		await view.act(async () => view.session().onCorrect());
		await view.wait(700);
		const secondKey = view.session().questionKey;
		// And a third time: nothing about the prompt changed from the second, only the question.
		await view.act(async () => view.session().onCorrect());
		await view.wait(700);
		const begun = view.calls.filter((call) => call.startsWith("begin:"));
		expect(begun).toHaveLength(3);
		expect(new Set(begun).size).toBe(1);
		expect(view.session().questionKey).not.toBe(secondKey);
		expect(view.session().questionKey).not.toBe(questionKey);
	} finally {
		Math.random = realRandom;
		await view.cleanup();
	}
});
