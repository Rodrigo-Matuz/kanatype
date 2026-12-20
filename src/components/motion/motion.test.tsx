import { expect, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { MotionLevel } from "@/lib/motion/level";
import { MotionLevelContext } from "./context";
import { PageMain } from "./PageMain";
import { Leaving, Presence, Reveal } from "./Reveal";
import { Stagger, StaggerItem } from "./Stagger";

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

test("a main animation starts hidden at reduced motion, and moves only a little", () => {
	const html = at(
		"reduced",
		<Reveal tier="main" kind="up">
			x
		</Reveal>,
	);
	expect(html).toContain("opacity:0");
	expect(html).toContain("translateY(6px)");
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

test("a page's main part fades in at reduced and rises at full", () => {
	expect(at("reduced", <PageMain className="a">x</PageMain>)).toContain("opacity:0");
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
