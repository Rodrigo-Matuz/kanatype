import { expect, test } from "bun:test";
import { buttonVariants } from "./button";

test("a delete button is quiet until reached, then red with white text; red already on a phone", () => {
	for (const variant of ["danger", "danger-ghost"] as const) {
		const classes = buttonVariants({ variant }).split(" ");
		expect(classes, variant).toContain("hover:bg-destructive");
		expect(classes, variant).toContain("hover:text-destructive-foreground");
		// The keyboard reaches it the same way the pointer does.
		expect(classes, variant).toContain("focus-visible:bg-destructive");
		// No hover on a touch screen: the border is red from the start.
		expect(classes, variant).toContain("[@media(hover:none)]:border-destructive");
	}
	// The icon is red at rest and follows the label to white when the button turns red.
	for (const variant of ["danger", "danger-ghost"] as const) {
		const classes = buttonVariants({ variant }).split(" ");
		expect(classes, variant).toContain("[&_svg]:text-destructive");
		for (const state of ["hover", "focus-visible", "active"]) {
			expect(classes, `${variant} ${state}`).toContain(
				`${state}:[&_svg]:text-destructive-foreground`,
			);
		}
	}
	// The outline version's dark-theme fill would otherwise win over the red one on focus and press.
	expect(buttonVariants({ variant: "danger" })).toContain("dark:focus-visible:bg-destructive");
	expect(buttonVariants({ variant: "danger" })).toContain("dark:active:bg-destructive");
	// The outline version also changes its dark-theme border, which would otherwise win.
	expect(buttonVariants({ variant: "danger" })).toContain(
		"dark:[@media(hover:none)]:border-destructive",
	);
});
