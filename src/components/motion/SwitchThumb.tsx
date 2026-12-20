import * as m from "motion/react-m";
import { useAllowed } from "@/components/motion/context";

/** How far the thumb of a switch travels, in pixels (the track is 44 wide, the thumb 16). */
const TRAVEL = 20;

/**
 * The knob of an on/off switch. At full motion it springs from side to side; otherwise the
 * stylesheet puts it in place (`.setting-switch[aria-checked="true"]`), so it jumps.
 */
export function SwitchThumb({ checked }: { checked: boolean }) {
	const lively = useAllowed("extra");
	if (!lively) return <span className="setting-switch-thumb" />;
	return (
		<m.span
			className="setting-switch-thumb"
			initial={false}
			animate={{ x: checked ? TRAVEL : 0 }}
			transition={{ type: "spring", stiffness: 700, damping: 32 }}
		/>
	);
}
