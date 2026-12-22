import RichText from "@/components/ui/rich-text";

/** Release notes, drawn with the app's small markdown. */
export default function ReleaseNotes({ markdown }: { markdown: string }) {
	return <RichText markdown={markdown} className="release-notes" />;
}
