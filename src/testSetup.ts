import { preloadPages } from "@/pages/lazyPages";

// Pages load on first visit in the app. In tests they are loaded up front, so a test that renders
// a route (or clicks a link to one) finds the page there instead of its empty fallback.
await preloadPages();
