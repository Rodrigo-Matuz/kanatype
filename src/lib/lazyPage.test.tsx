import { expect, test } from "bun:test";
import { Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { lazyPage } from "./lazyPage";

const html = (page: React.ReactNode) =>
	renderToStaticMarkup(<Suspense fallback="waiting">{page}</Suspense>);

test("a page shows the fallback until it has loaded, then renders at once with its props", async () => {
	let loads = 0;
	const Page = lazyPage<{ name: string }>(async () => {
		loads++;
		return { default: ({ name }) => <p>Hello {name}</p> };
	});
	expect(html(<Page name="a" />)).toBe("waiting");
	await Page.preload();
	expect(html(<Page name="Rodrigo" />)).toBe("<p>Hello Rodrigo</p>");
	// However many times it is asked for, the page is fetched once.
	await Page.preload();
	html(<Page name="b" />);
	expect(loads).toBe(1);
});

test("preloading before the first render skips the fallback entirely", async () => {
	const Page = lazyPage(async () => ({ default: () => <p>ready</p> }));
	await Page.preload();
	expect(html(<Page />)).toBe("<p>ready</p>");
});
