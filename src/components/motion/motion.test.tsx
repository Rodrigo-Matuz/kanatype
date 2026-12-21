import { expect, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { MotionLevel } from "@/lib/motion/level";
import { AnimatedDetails } from "./AnimatedDetails";
import { AnswerSwap, CardSwap } from "./CardSwap";
import { Collapse } from "./Collapse";
import { CountUp } from "./CountUp";
import { MotionLevelContext } from "./context";
import { DrawnLine } from "./DrawnLine";
import { Dropdown } from "./Dropdown";
import { Headline } from "./Headline";
import { IconSwap } from "./IconSwap";
import { PageMain } from "./PageMain";
import { Leaving, Presence, Reveal } from "./Reveal";
import { Stagger, StaggerItem } from "./Stagger";
import { SwitchThumb } from "./SwitchThumb";

/** The markup of `node` as it is first drawn at `level`, before any animation has run. */
function at(level: MotionLevel, node: ReactNode): string {
	return renderToStaticMarkup(
		<MotionLevelContext.Provider value={level}>{node}</MotionLevelContext.Provider>,
	);
}

test("with no motion nothing starts hidden or moved", () => {
	for (const node of [
		<Reveal key="r" tier="main" kind="up">
			x
		</Reveal>,
		<PageMain key="p">x</PageMain>,
		<Leaving key="l" tier="main">
			x
		</Leaving>,
		<Stagger key="s">
			<StaggerItem>x</StaggerItem>
		</Stagger>,
	]) {
		expect(at("none", node)).not.toContain("opacity");
		expect(at("none", node)).not.toContain("transform");
	}
});

test("a main animation only fades at reduced motion: it starts hidden and does not move", () => {
	const html = at(
		"reduced",
		<Reveal tier="main" kind="up">
			x
		</Reveal>,
	);
	expect(html).toContain("opacity:0");
	expect(html).not.toContain("transform");
});

test("something that replaces another starts part way at reduced motion, from nothing at full", () => {
	const swap = (
		<Reveal tier="main" swap>
			x
		</Reveal>
	);
	expect(at("reduced", swap)).toContain("opacity:0.35");
	expect(at("full", swap)).toContain("opacity:0.001");
});

test("an extra animation plays only at full motion", () => {
	const reveal = (
		<Reveal tier="extra" kind="up">
			x
		</Reveal>
	);
	expect(at("reduced", reveal)).toBe("<div>x</div>");
	expect(at("none", reveal)).toBe("<div>x</div>");
	expect(at("full", reveal)).toContain("translateY(18px)");
	expect(at("reduced", <StaggerItem>x</StaggerItem>)).toBe("<li>x</li>");
	expect(
		at(
			"full",
			<Stagger>
				<StaggerItem>x</StaggerItem>
			</Stagger>,
		),
	).toContain("opacity:0");
});

test("a page's main part settles in at reduced and rises at full", () => {
	expect(at("reduced", <PageMain className="a">x</PageMain>)).toContain("opacity:0.35");
	expect(at("reduced", <PageMain className="a">x</PageMain>)).not.toContain("transform");
	expect(at("full", <PageMain className="a">x</PageMain>)).toContain("translateY(18px)");
	expect(at("full", <PageMain className="a">x</PageMain>)).toContain('class="a"');
});

test("scrolling into view waits only at full motion", () => {
	const node = (
		<Reveal tier="main" inView>
			x
		</Reveal>
	);
	// Server markup has no viewport yet: at reduced it comes in at once, at full it waits hidden.
	expect(at("reduced", node)).toContain("opacity:0");
	expect(at("full", node)).toContain("opacity:0");
});

test("Presence renders its children as they are where the level allows no motion", () => {
	expect(
		at(
			"none",
			<Presence>
				<p>x</p>
			</Presence>,
		),
	).toBe("<p>x</p>");
	expect(
		at(
			"reduced",
			<Presence tier="extra">
				<p>x</p>
			</Presence>,
		),
	).toBe("<p>x</p>");
});

test("an element can render as another tag", () => {
	expect(
		at(
			"none",
			<Reveal as="section" id="a">
				x
			</Reveal>,
		),
	).toBe('<section id="a">x</section>');
});

test("a heading, a panel, a figure and a chart line are plain elements at reduced and no motion", () => {
	for (const level of ["none", "reduced"] as const) {
		expect(at(level, <Headline className="a">Two words</Headline>)).toBe(
			'<h1 class="a">Two words</h1>',
		);
		expect(
			at(
				level,
				<Collapse id="p" className="info" open={false}>
					x
				</Collapse>,
			),
		).toBe('<div id="p" class="info" hidden="">x</div>');
		expect(at(level, <CountUp value={1234} format={(n) => `n${Math.round(n)}`} />)).toBe(
			"n1234",
		);
		expect(at(level, <SwitchThumb checked />)).toBe(
			'<span class="setting-switch-thumb"></span>',
		);
		expect(at(level, <DrawnLine points="0,0 1,1" className="line" />)).toBe(
			'<polyline points="0,0 1,1" class="line"></polyline>',
		);
		expect(at(level, <IconSwap which="a">i</IconSwap>)).toBe("i");
	}
});

test("at full motion a heading splits into words that rise in, and a closed panel starts at no height", () => {
	const heading = at("full", <Headline>Two words</Headline>);
	expect(heading).toContain("Two");
	expect(heading).toContain("words");
	expect(heading).toContain("opacity:0");
	const panel = at(
		"full",
		<Collapse id="p" open={false}>
			x
		</Collapse>,
	);
	expect(panel).toContain("height:0");
	expect(panel).toContain("visibility:hidden");
	expect(
		at(
			"full",
			<Collapse id="p" open>
				x
			</Collapse>,
		),
	).not.toContain("height:0");
});

test("the menu keeps its own element and name at every level", () => {
	for (const level of ["none", "reduced", "full"] as const) {
		const html = at(
			level,
			<Dropdown open={false} id="menu" className="actions" label="Pages">
				x
			</Dropdown>,
		);
		expect(html).toContain('id="menu"');
		expect(html).toContain('aria-label="Pages"');
		expect(html.startsWith("<nav")).toBe(true);
	}
});

test("a details panel is the native element below full motion and starts closed at full", () => {
	const panel = (
		<AnimatedDetails className="sources" summary="About">
			<p>text</p>
		</AnimatedDetails>
	);
	for (const level of ["none", "reduced"] as const) {
		expect(at(level, panel)).toBe(
			'<details class="sources"><summary>About</summary><p>text</p></details>',
		);
	}
	const full = at("full", panel);
	expect(full).toContain("<summary>About</summary>");
	expect(full).not.toContain(" open");
	expect(full).toContain("height:0");
});

test("a card's face and its answer are plain elements unless motion is full", () => {
	for (const level of ["none", "reduced"] as const) {
		expect(
			at(
				level,
				<CardSwap cardKey="a" direction={1} className="face">
					x
				</CardSwap>,
			),
		).toBe('<span class="face">x</span>');
		expect(at(level, <AnswerSwap shown>y</AnswerSwap>)).toBe("y");
	}
});

test("at full motion the face and the answer are drawn at rest first, so a new card does not animate twice", () => {
	const face = at(
		"full",
		<CardSwap cardKey="a" direction={1} className="face">
			x
		</CardSwap>,
	);
	expect(face).toContain('class="face"');
	// initial={false}: the first draw is the resting state, not the hidden starting one.
	expect(face).not.toContain("opacity:0");
	const answer = at("full", <AnswerSwap shown>y</AnswerSwap>);
	expect(answer).toContain(">y<");
	expect(answer).not.toContain("opacity:0");
});
