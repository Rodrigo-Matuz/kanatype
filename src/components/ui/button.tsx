import * as Slot from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as m from "motion/react-m";
import type * as React from "react";

import { useAllowed } from "@/components/motion/context";

import { cn } from "@/lib/utils";

// The icon of a delete button is red at rest; when the button turns red it goes white with the
// label, or it would vanish on the red fill. `hover:` only applies where a device can hover, so a
// tap on a phone does not leave it stuck white.
const DANGER_ICON =
	"[&_svg]:text-danger-text hover:[&_svg]:text-destructive-foreground focus-visible:[&_svg]:text-destructive-foreground active:[&_svg]:text-destructive-foreground";

const buttonVariants = cva(
	"group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
				outline:
					"border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
				secondary:
					"bg-secondary text-secondary-foreground hover:bg-secondary/80 aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
				ghost: "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
				destructive:
					"bg-destructive/10 text-danger-text hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
				link: "text-accent-text underline-offset-4 hover:underline",
				// A delete button: quiet until the pointer or the keyboard reaches it, then red with
				// white text. A phone has no hover, so its border is red from the start.
				danger: `${DANGER_ICON} border-border bg-background hover:border-destructive hover:bg-destructive hover:text-destructive-foreground focus-visible:border-destructive focus-visible:bg-destructive focus-visible:text-destructive-foreground focus-visible:ring-destructive/40 active:border-destructive active:bg-destructive active:text-destructive-foreground dark:border-input dark:bg-input/30 dark:hover:border-destructive dark:hover:bg-destructive dark:focus-visible:bg-destructive dark:active:bg-destructive dark:focus-visible:border-destructive dark:[@media(hover:none)]:border-destructive [@media(hover:none)]:border-destructive`,
				"danger-ghost": `${DANGER_ICON} hover:bg-destructive hover:text-destructive-foreground focus-visible:bg-destructive focus-visible:text-destructive-foreground focus-visible:ring-destructive/40 active:bg-destructive active:text-destructive-foreground [@media(hover:none)]:border-destructive`,
			},
			size: {
				default:
					"h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
				xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
				sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
				lg: "h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
				icon: "size-8",
				"icon-xs":
					"size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
				"icon-sm":
					"size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
				"icon-lg": "size-9",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

/**
 * A button styled by `variant` and `size`. With `asChild` it passes those styles and props to its
 * child element (for example a link) instead of rendering a `<button>`. At full motion it lifts a
 * little under the pointer and gives under a press.
 */
function Button({
	className,
	variant = "default",
	size = "default",
	asChild = false,
	...props
}: React.ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
	}) {
	const Comp = asChild ? Slot.Root : "button";
	// At full motion a button lifts a little under the pointer and gives under a press. A button
	// that renders as a link (`asChild`) keeps the plain element, so its child stays in charge.
	const lively = useAllowed("extra");

	if (lively && !asChild) {
		// Motion types its drag and animation callbacks differently from React's; buttons never use them.
		const rest = props as unknown as React.ComponentProps<typeof m.button>;
		return (
			<m.button
				data-slot="button"
				data-variant={variant}
				data-size={size}
				className={cn(buttonVariants({ variant, size, className }))}
				whileHover={props.disabled ? undefined : { y: -1 }}
				whileTap={props.disabled ? undefined : { scale: 0.96 }}
				transition={{ type: "spring", stiffness: 600, damping: 30 }}
				{...rest}
			/>
		);
	}

	return (
		<Comp
			data-slot="button"
			data-variant={variant}
			data-size={size}
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
