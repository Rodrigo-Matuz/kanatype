import { useEffect, useState } from "react";
import { useCardServices } from "@/hooks/useCardServices";

/** How many cards the learner has, or null until they are loaded (or if they can't be opened). */
export function useCardCount(): number | null {
	const services = useCardServices();
	const [count, setCount] = useState<number | null>(null);
	useEffect(() => {
		if (services.state !== "ready") return;
		let cancelled = false;
		void services.library
			.usage()
			.then((usage) => {
				if (!cancelled) setCount(usage.count);
			})
			.catch(() => undefined);
		return () => {
			cancelled = true;
		};
	}, [services]);
	return count;
}
