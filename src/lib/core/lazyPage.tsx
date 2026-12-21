import { type ComponentType, createElement, use } from "react";

type Entry<P> = { loaded?: ComponentType<P>; preload: () => Promise<void> };

/** Shows the page once it is loaded, waiting for it (inside a `<Suspense>`) the first time. */
function Loaded<P extends object>({ entry, props }: { entry: Entry<P>; props: P }) {
	if (!entry.loaded) use(entry.preload());
	const Page = entry.loaded as ComponentType<P>;
	return <Page {...props} />;
}

/**
 * A page that is fetched the first time it is shown, like `React.lazy`, with one addition:
 * `preload()` fetches it ahead of time. Once it has loaded, the page renders at once, with no
 * fallback, which is what tests need (see src/testSetup.ts) and what makes a second visit instant.
 * Show it inside a `<Suspense>`.
 */
export function lazyPage<P extends object = Record<string, never>>(
	load: () => Promise<{ default: ComponentType<P> }>,
) {
	let loading: Promise<void> | undefined;
	const entry: Entry<P> = {
		preload: () => {
			loading ??= load().then((module) => {
				entry.loaded = module.default;
			});
			return loading;
		},
	};
	// The hook lives in `Loaded`, outside this factory (which runs once per page, at load time, never
	// while rendering); this only hands it the page's entry.
	const page = (props: P) => createElement(Loaded<P>, { entry, props });
	return Object.assign(page, { preload: entry.preload });
}
