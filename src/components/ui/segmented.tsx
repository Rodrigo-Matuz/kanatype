import * as m from "motion/react-m";
import { type ReactNode, useId } from "react";
import { useAllowed } from "@/components/motion/context";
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
 * grow to finger-sized targets on touch screens (see `.segmented-control` in App.css). At full
 * motion the filled background slides from one choice to the next.
 */
export function SegmentedControl<T extends string | number>({
	legend,
	value,
	options,
	onChange,
	className,
	legendClassName,
}: Props<T>) {
	// At full motion the filled background is one shape that slides from the old choice to the new.
	const lively = useAllowed("extra");
	const pill = useId();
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
						className={
							lively && option.value === value ? "relative bg-transparent" : undefined
						}
						aria-pressed={option.value === value}
						aria-label={option.ariaLabel}
						lang={option.lang}
						onClick={() => {
							if (option.value !== value) onChange(option.value);
						}}
					>
						{lively ? (
							<>
								{option.value === value && (
									<m.span
										aria-hidden="true"
										layoutId={pill}
										className="absolute -inset-px rounded-[inherit] bg-primary"
										transition={{ type: "spring", stiffness: 520, damping: 38 }}
									/>
								)}
								<span className="relative inline-flex items-center gap-[inherit]">
									{option.label}
								</span>
							</>
						) : (
							option.label
						)}
					</Button>
				))}
			</div>
		</fieldset>
	);
}
