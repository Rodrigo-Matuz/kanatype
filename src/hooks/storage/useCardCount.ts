import { useEffect, useState } from "react";
import { useCardServices } from "@/hooks/storage/useCardServices";
import { onLibraryChanged } from "@/lib/storage/changes";

/** How many cards the learner has, or null until they are loaded (or if they can't be opened). */
export function useCardCount(): number | null {
	const services = useCardServices();
	const [count, setCount] = useState<number | null>(null);
	useEffect(() => {
		if (services.state !== "ready") return;
		let cancelled = false;
		const load = () =>
			void services.library
				.usage()
				.then((usage) => {
					if (!cancelled) setCount(usage.count);
				})
				.catch(() => undefined);
		load();
		// An assistant may add or delete cards while this page is open.
		const stop = onLibraryChanged(load);
		return () => {
			cancelled = true;
			stop();
		};
	}, [services]);
	return count;
}
