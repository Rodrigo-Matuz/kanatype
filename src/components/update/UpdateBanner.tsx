import { Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import UpdateDialog from "./UpdateDialog";
import { useUpdate } from "./UpdateProvider";

/** Reference page: "New update vX.Y.Z" with a button that opens the update card. */
export default function UpdateBanner({
	notify,
}: {
	notify: (message: string, tone?: "success" | "error") => void;
}) {
	const { t } = useLanguage();
	const { state } = useUpdate();
	const [open, setOpen] = useState(false);
	if (!("candidate" in state)) return null;
	return (
		<>
			<section
				className="update-banner"
				aria-label={t("update.newVersion", { version: state.candidate.version })}
			>
				<Sparkles aria-hidden="true" size={18} />
				<strong>{t("update.newVersion", { version: state.candidate.version })}</strong>
				<Button
					type="button"
					size="sm"
					aria-haspopup="dialog"
					onClick={() => setOpen(true)}
				>
					{t("update.bannerAction")}
				</Button>
			</section>
			{open && <UpdateDialog onClose={() => setOpen(false)} notify={notify} />}
		</>
	);
}
