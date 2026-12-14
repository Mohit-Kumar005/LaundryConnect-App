import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage, type Language } from "@/lib/i18n";

const OPTIONS: { value: Language; labelKey: "lang.english" | "lang.hindi" }[] = [
  { value: "en", labelKey: "lang.english" },
  { value: "hi", labelKey: "lang.hindi" },
];

/** Compact globe switcher shown in the public header and dashboard header. */
export function LanguageSwitcher() {
  const { language, setLanguage, t } = useLanguage();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Change language">
          <Languages className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {OPTIONS.map((opt) => (
          <DropdownMenuItem
            key={opt.value}
            onSelect={() => setLanguage(opt.value)}
            className={language === opt.value ? "font-semibold text-primary" : undefined}
          >
            {t(opt.labelKey)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
