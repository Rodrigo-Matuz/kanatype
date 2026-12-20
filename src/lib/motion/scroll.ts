/** How far down a scroll position is, from 0 to 1. A page that does not scroll is at 0. */
export function scrollShare(top: number, scrollHeight: number, clientHeight: number): number {
	const room = scrollHeight - clientHeight;
	if (room <= 0) return 0;
	return Math.min(1, Math.max(0, top / room));
}
