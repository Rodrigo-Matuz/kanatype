import { keyboardHints, usePreference } from "@/lib/core/preferences";
import { touchFirst } from "@/lib/platform/platform";

/**
 * Whether to show hints that only make sense with a keyboard (hold Tab, press 1 to 9, Enter,
 * Ctrl and +). Off on touch screens always, and off anywhere when the user turned them off in
 * Settings. The shortcuts themselves keep working either way.
 */
export function useKeyboardHints(): boolean {
	const [wanted] = usePreference(keyboardHints);
	return wanted && !touchFirst();
}
