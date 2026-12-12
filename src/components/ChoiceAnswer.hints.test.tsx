import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { getPracticePool } from "@/data/practice-pool";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import ChoiceAnswer from "./ChoiceAnswer";

const keys = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
	"matchMedia",
] as const;

async function status(setup: { hints?: "off"; touch?: boolean }) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = keys.map((key) => [key, scope[key]] as const);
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
		matchMedia: () => ({ matches: setup.touch === true }),
	});
	if (setup.hints) window.localStorage.setItem("kanatype-keyboard-hints", setup.hints);
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	const pool = getPracticePool(["hiragana"], { level: 5, scope: "through" });
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<ChoiceAnswer
						currentItem={pool[0]}
						pool={pool}
						count={4}
						onCorrect={() => {}}
						onSkip={() => {}}
						onWrong={() => {}}
					/>
				</LanguageProvider>,
			);
		});
		return {
			text: host.querySelector("output")?.textContent,
			hints: host.querySelector(".answer-area")?.getAttribute("data-hints"),
		};
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
}

test("the grid explains the number keys only when keyboard hints are shown", async () => {
	expect(await status({})).toEqual({
		text: "Tap an option, or press a key from 1 to 4.",
		hints: "on",
	});
	expect(await status({ touch: true })).toEqual({ text: "Tap an option.", hints: "off" });
	expect(await status({ hints: "off" })).toEqual({ text: "Tap an option.", hints: "off" });
});
