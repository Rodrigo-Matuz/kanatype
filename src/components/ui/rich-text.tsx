import { Fragment } from "react";
import { openExternal } from "@/lib/platform/openExternal";
import { type Inline, parseNotes } from "@/lib/update/markdown";

/**
 * Renders parsed text: bold, italic, code and links. A link opens in the system browser and shows
 * its address on hover.
 */
function InlineText({ content }: { content: Inline[] }) {
	return content.map((part, index) => {
		const key = `${index}-${part.kind}`;
		if (part.kind === "link") {
			// Opened in the system browser; the destination shows on hover.
			return (
				<a
					key={key}
					href={part.href}
					title={part.href}
					rel="noopener noreferrer"
					target="_blank"
					onClick={(event) => {
						event.preventDefault();
						void openExternal(part.href);
					}}
				>
					{part.text}
				</a>
			);
		}
		if (part.kind === "bold") return <strong key={key}>{part.text}</strong>;
		if (part.kind === "italic") return <em key={key}>{part.text}</em>;
		if (part.kind === "code") return <code key={key}>{part.text}</code>;
		return <Fragment key={key}>{part.text}</Fragment>;
	});
}

/**
 * The small markdown of `lib/update/markdown.ts` as plain React elements: never HTML, only https
 * links. Used by the release notes and by the longer texts in Settings and Privacy. Give it
 * catalog text only, never anything a user typed: it would be read as markup.
 */
export default function RichText({
	markdown,
	className = "rich-text",
}: {
	markdown: string;
	className?: string;
}) {
	const blocks = parseNotes(markdown);
	return (
		<div className={className}>
			{blocks.map((block, index) => {
				const key = `${index}-${block.kind}`;
				if (block.kind === "heading") {
					const Heading = block.level === 1 ? "h3" : "h4";
					return (
						<Heading key={key} data-level={block.level}>
							<InlineText content={block.content} />
						</Heading>
					);
				}
				if (block.kind === "list") {
					return (
						<ul key={key}>
							{block.items.map((item, itemIndex) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: static parsed text
								<li key={itemIndex}>
									<InlineText content={item} />
								</li>
							))}
						</ul>
					);
				}
				return (
					<p key={key}>
						<InlineText content={block.content} />
					</p>
				);
			})}
		</div>
	);
}
