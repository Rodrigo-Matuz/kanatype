import { Fragment, type ReactNode } from "react";
import { Kbd, KbdGroup } from "@/components/ui/kbd";

/** Text that names keys writes each one (or each combination) between double square brackets. */
const KEY_MARKER = /\[\[([^\]]+)\]\]/g;

/** "Shift+Enter" is two keys; a lone "+" is the plus key itself. */
export function splitKeys(combo: string): string[] {
	if (combo === "+") return ["+"];
	return combo.split("+").filter((key) => key !== "");
}

/**
 * Turns a sentence such as `Press [[Enter]] to check, or [[Shift+Enter]] to skip.` into text with
 * real key caps, so keys never look like ordinary words. Text without markers comes back as is.
 */
export function renderKeys(text: string): ReactNode {
	const parts = text.split(KEY_MARKER);
	if (parts.length === 1) return text;
	return parts.map((part, index) => {
		if (index % 2 === 0) return part;
		const keys = splitKeys(part);
		const id = `${index}-${part}`;
		if (keys.length === 1) return <Kbd key={id}>{keys[0]}</Kbd>;
		// A combination never repeats a key, so the keys pressed so far identify each one.
		return (
			<KbdGroup key={id}>
				{keys.map((key, at) => {
					const path = keys.slice(0, at + 1).join("+");
					return (
						<Fragment key={path}>
							{at > 0 && (
								<span aria-hidden="true" className="kbd-plus">
									+
								</span>
							)}
							<Kbd>{key}</Kbd>
						</Fragment>
					);
				})}
			</KbdGroup>
		);
	});
}

/** The same sentence without the markers, for places that cannot show key caps (titles, labels). */
export function plainKeys(text: string): string {
	return text.replace(KEY_MARKER, "$1");
}
