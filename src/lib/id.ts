/**
 * A new random id: a UUID v4, as the schema expects for every row ("Ids are UUID text", see
 * storage/schema.ts). `crypto.randomUUID` where there is one, otherwise the same format from
 * `Math.random` (old WebViews and plain test environments).
 */
export function newId(): string {
	if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
	return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
		const r = Math.floor(Math.random() * 16);
		return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
	});
}
