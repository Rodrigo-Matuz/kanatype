import { type ComponentType, use } from "react";

/**
 * A page that is fetched the first time it is shown, like `React.lazy`, with one addition:
 * `preload()` fetches it ahead of time. Once it has loaded, the page renders at once, with no
 * fallback, which is what tests need (see src/testSetup.ts) and what makes a second visit instant.
 * Show it inside a `<Suspense>`.
 */
export function lazyPage<P extends object = Record<string, never>>(
	load: () => Promise<{ default: ComponentType<P> }>,
) {
	let loaded: ComponentType<P> | undefined;
	let loading: Promise<void> | undefined;
	const preload = () => {
		loading ??= load().then((module) => {
			loaded = module.default;
		});
		return loading;
	};
	function LazyPage(props: P) {
		if (!loaded) use(preload());
		const Page = loaded as ComponentType<P>;
		return <Page {...props} />;
	}
	return Object.assign(LazyPage, { preload });
}
