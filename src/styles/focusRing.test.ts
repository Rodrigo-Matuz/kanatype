import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buttonVariants } from "@/components/ui/button";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");

test("keyboard focus is one solid 2px ring in the ring colour, never a faded one", () => {
	for (const variant of ["default", "outline", "ghost", "danger", "danger-ghost"] as const) {
		const classes = buttonVariants({ variant }).split(" ");
		for (const part of ["outline-2", "outline-solid", "outline-offset-2", "outline-ring"]) {
			expect(classes, variant).toContain(`focus-visible:${part}`);
		}
		expect(classes, variant).not.toContain("outline-none");
		expect(classes.join(" "), variant).not.toMatch(/focus-visible:ring-/);
	}
	expect(css).not.toContain("outline-ring/");
	expect(css).not.toMatch(/outline: \d+px solid var\(--primary\)/);
	expect(css).not.toMatch(/outline: 3px solid var\(--ring\)/);
});
