import { cn } from "@/lib/utils";

/** A key cap: for any key the app asks the learner to press. */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
	return (
		<kbd
			data-slot="kbd"
			className={cn(
				"pointer-events-none inline-flex h-6 w-fit min-w-6 items-center justify-center gap-1 rounded-[5px] border border-b-2 border-border bg-muted px-1.5 align-baseline font-sans text-[length:max(11px,0.8em)] leading-none font-semibold whitespace-nowrap text-foreground select-none in-data-[slot=tooltip-content]:bg-background/20 in-data-[slot=tooltip-content]:text-background dark:in-data-[slot=tooltip-content]:bg-background/10 [&_svg:not([class*='size-'])]:size-3",
				className,
			)}
			{...props}
		/>
	);
}

/** Several keys pressed together, as in Shift + Enter. */
function KbdGroup({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<kbd
			data-slot="kbd-group"
			className={cn("inline-flex items-center gap-1 align-baseline", className)}
			{...props}
		/>
	);
}

export { Kbd, KbdGroup };
