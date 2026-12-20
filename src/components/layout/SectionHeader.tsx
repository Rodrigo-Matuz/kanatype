/** A section's `h2` title with a thin rule filling the rest of the line. */
export function SectionHeader({ title }: { title: string }) {
	return (
		<div className="flex items-center gap-5 mb-5">
			<h2 className="font-bold text-(--red-text) text-xl tracking-tight">{title}</h2>
			<div className="flex-1 bg-border h-px" />
		</div>
	);
}
