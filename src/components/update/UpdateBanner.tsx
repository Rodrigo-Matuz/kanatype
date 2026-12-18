import { ChevronRight, Sparkles } from "lucide-react";
import { useState } from "react";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import UpdateDialog from "./UpdateDialog";
import { useUpdate } from "./UpdateProvider";

/** Settings page: a "New update vX.Y.Z" row that opens the update card. */
export default function UpdateBanner({ notify }: { notify: Notify }) {
	const { t } = useLanguage();
	const { state } = useUpdate();
	const [open, setOpen] = useState(false);
	if (!("candidate" in state)) return null;
	return (
		<>
			{/* One compact row; the whole row opens the update card. */}
			<button
				type="button"
				className="update-banner"
				aria-haspopup="dialog"
				onClick={() => setOpen(true)}
			>
				<Sparkles aria-hidden="true" size={16} />
				<strong>{t("update.newVersion", { version: state.candidate.version })}</strong>
				<span className="update-banner-action">
					{t("update.bannerAction")}
					<ChevronRight aria-hidden="true" size={16} />
				</span>
			</button>
			{open && <UpdateDialog onClose={() => setOpen(false)} notify={notify} />}
		</>
	);
}
