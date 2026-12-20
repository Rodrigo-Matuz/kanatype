import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * One tab of `ResultsTabs`: `id` identifies it (and is what `onChange` receives), `label` is
 * what the tab button shows.
 */
export type TabItem<T extends string> = { id: T; label: ReactNode };

/**
 * Tabs as the ARIA pattern describes them: one tab stop for the row, arrow keys (and Home and
 * End) move between tabs, and the panel below belongs to the selected one.
 */
export default function ResultsTabs<T extends string>({
	label,
	tabs,
	value,
	onChange,
	children,
}: {
	label: string;
	tabs: readonly TabItem<T>[];
	value: T;
	onChange: (id: T) => void;
	children: ReactNode;
}) {
	const base = useId();
	const refs = useRef<Record<string, HTMLButtonElement | null>>({});
	const tabId = (id: string) => `${base}-tab-${id}`;
	const panelId = (id: string) => `${base}-panel-${id}`;

	const move = (event: KeyboardEvent, index: number) => {
		const last = tabs.length - 1;
		const next =
			event.key === "ArrowRight"
				? (index + 1) % tabs.length
				: event.key === "ArrowLeft"
					? (index - 1 + tabs.length) % tabs.length
					: event.key === "Home"
						? 0
						: event.key === "End"
							? last
							: null;
		if (next === null) return;
		event.preventDefault();
		const target = tabs[next];
		onChange(target.id);
		refs.current[target.id]?.focus();
	};

	return (
		<div className="results-tabs">
			<div className="results-tablist" role="tablist" aria-label={label}>
				{tabs.map((tab, index) => (
					<button
						key={tab.id}
						ref={(node) => {
							refs.current[tab.id] = node;
						}}
						id={tabId(tab.id)}
						type="button"
						role="tab"
						aria-selected={tab.id === value}
						aria-controls={panelId(tab.id)}
						tabIndex={tab.id === value ? 0 : -1}
						className={cn("results-tab", tab.id === value && "results-tab-on")}
						onClick={() => onChange(tab.id)}
						onKeyDown={(event) => move(event, index)}
					>
						{tab.label}
					</button>
				))}
			</div>
			<div
				className="results-tabpanel"
				role="tabpanel"
				id={panelId(value)}
				aria-labelledby={tabId(value)}
			>
				{children}
			</div>
		</div>
	);
}
