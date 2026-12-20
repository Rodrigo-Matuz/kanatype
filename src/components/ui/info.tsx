import { Info } from "lucide-react";
import { useId, useState } from "react";
import { Collapse } from "@/components/motion/Collapse";

/** The open state and ids shared by an (i) button and the panel it controls. */
export function useInfo() {
	const panelId = useId();
	const [open, setOpen] = useState(false);
	return { open, panelId, toggle: () => setOpen((value) => !value), close: () => setOpen(false) };
}

/**
 * The (i) at the start of a title: a 44px target around an 18px glyph that shows or hides a panel
 * with the long explanation. `label` names it for what it explains ("More about {title}").
 */
export function InfoButton({
	label,
	open,
	panelId,
	onToggle,
	onClose,
}: {
	label: string;
	open: boolean;
	panelId: string;
	onToggle: () => void;
	onClose: () => void;
}) {
	return (
		<button
			type="button"
			className="info-button"
			aria-expanded={open}
			aria-controls={panelId}
			aria-label={label}
			title={label}
			onClick={onToggle}
			onKeyDown={(event) => {
				// The panel is text only, so the focus stays on the button: Escape closes it.
				if (event.key === "Escape" && open) {
					event.stopPropagation();
					onClose();
				}
			}}
		>
			<Info aria-hidden="true" size={18} />
		</button>
	);
}

/** The long explanation behind an (i). Hidden, not only invisible, while closed; it unfolds when opened. */
export function InfoPanel({
	id,
	open,
	children,
}: {
	id: string;
	open: boolean;
	children: React.ReactNode;
}) {
	return (
		<Collapse id={id} className="info-panel" open={open}>
			{children}
		</Collapse>
	);
}
