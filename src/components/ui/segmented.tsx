import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * One button of a `SegmentedControl`: `value` is what `onChange` receives and `label` is what
 * the button shows. `lang` is set as the button's language attribute.
 */
export type SegmentedOption<T extends string | number> = {
	value: T;
	label: ReactNode;
	/** Only when the visible label is not a usable name on its own (e.g. icon + "3×3"). */
	ariaLabel?: string;
	lang?: string;
};

type Props<T extends string | number> = {
	legend: ReactNode;
	value: T;
	options: readonly SegmentedOption<T>[];
	onChange: (value: T) => void;
	className?: string;
	legendClassName?: string;
};

/**
 * A row of toggle buttons for a small, mutually exclusive choice. Replaces native selects
 * where every option fits on screen: one tap instead of open-scroll-pick, and the buttons
 * grow to finger-sized targets on touch screens (see `.segmented-control` in App.css).
 */
export function SegmentedControl<T extends string | number>({
	legend,
	value,
	options,
	onChange,
	className,
	legendClassName,
}: Props<T>) {
	return (
		<fieldset className={cn("segmented-control", className)}>
			<legend className={legendClassName}>{legend}</legend>
			<div className="segmented-options">
				{options.map((option) => (
					<Button
						key={String(option.value)}
						type="button"
						size="sm"
						variant={option.value === value ? "default" : "outline"}
						aria-pressed={option.value === value}
						aria-label={option.ariaLabel}
						lang={option.lang}
						onClick={() => {
							if (option.value !== value) onChange(option.value);
						}}
					>
						{option.label}
					</Button>
				))}
			</div>
		</fieldset>
	);
}
