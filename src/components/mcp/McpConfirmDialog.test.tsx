import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Shown } from "@/lib/mcp/session";
import type { CardView } from "@/lib/mcp/tools";
import McpConfirmDialog from "./McpConfirmDialog";

const card = (
	question: string,
	answers: string[] = [],
	folder = "",
	labels: string[] = [],
): CardView => ({
	question,
	answers,
	folder,
	labels,
});

const render = (change: Shown["change"], seconds = 55) =>
	renderToStaticMarkup(
		<McpConfirmDialog
			shown={{ change, deadline: Date.now() + seconds * 1000, decide: () => {} }}
		/>,
	);

test("adding names how many cards, shows them, and counts the ones not shown", () => {
	const html = render({
		kind: "add",
		total: 30,
		folders: ["Food"],
		sample: [card("すし", ["sushi", "raw fish"], "Japanese::Food", ["n5"]), card("桜")],
	});
	expect(html).toContain("Add 30 cards?");
	expect(html).toContain("すし");
	expect(html).toContain("sushi · raw fish");
	expect(html).toContain("Japanese › Food");
	expect(html).toContain("#n5");
	expect(html).toContain("No typed answer");
	expect(html).toContain("No folder");
	expect(html).toContain("and 28 more");
	expect(html).toContain("An AI assistant you connected wants to change your cards.");
});

test("one card reads as one card", () => {
	expect(
		render({ kind: "add", total: 1, folders: [""], sample: [card("犬", ["dog"])] }),
	).toContain("Add 1 card?");
	const del = render({ kind: "delete", total: 1, sample: [card("犬", ["dog"])] });
	expect(del).toContain("Delete 1 card?");
	expect(del).toContain("This cannot be undone.");
	expect(
		render({ kind: "add", total: 2, folders: [""], sample: [card("a"), card("b")] }),
	).not.toContain("more");
});

test("a change shows the card as it is now and as it will be", () => {
	const html = render({
		kind: "update",
		before: card("犬", ["dog"]),
		after: card("犬", ["dog", "puppy"], "Animals"),
	});
	expect(html).toContain("Change this card?");
	expect(html.indexOf("Now")).toBeLessThan(html.indexOf("Changed to"));
	expect(html).toContain("dog · puppy");
	expect(html).not.toContain("This cannot be undone.");
});

test("the learner always sees how long the question stays open, and Decline comes first", () => {
	const html = render({ kind: "delete", total: 2, sample: [card("a"), card("b")] }, 42);
	expect(html).toMatch(/Waiting for your answer: (41|42) s/);
	// Decline is first, so it is the button that has focus when the window opens.
	expect(html.indexOf("Decline")).toBeLessThan(html.indexOf("Allow"));
	expect(html).toContain('role="dialog"');
	expect(html).toContain('aria-modal="true"');
});

test("a deleted card's text is shown as text, never as markup", () => {
	const html = render({
		kind: "delete",
		total: 1,
		sample: [card("<img src=x onerror=alert(1)>", ["<script>alert(1)</script>"])],
	});
	expect(html).not.toContain("<img");
	expect(html).not.toContain("<script>");
	expect(html).toContain("&lt;img");
});

test("a text to add shows its title, its size and where it is cut, as text only", () => {
	const html = render({
		kind: "add_text",
		text: {
			title: "春 <b>spring</b>",
			characters: 1234,
			preview: "桜が咲いた。<script>x</script>",
			cut: true,
		},
	});
	expect(html).toContain("Add this text?");
	expect(html).toContain("An AI assistant you connected wants to add a text to your library.");
	expect(html).not.toContain("wants to change your cards");
	expect(html).toContain("1,234 characters");
	expect(html).toContain("桜が咲いた。");
	expect(html).toContain("…");
	expect(html).not.toContain("<script>");
	expect(html).not.toContain("<b>");
	expect(html).toContain("&lt;b&gt;spring");
	// A whole short text gets no ellipsis.
	const whole = render({
		kind: "add_text",
		text: { title: "短い", characters: 3, preview: "犬が走る", cut: false },
	});
	expect(whole).not.toContain("…");
});
