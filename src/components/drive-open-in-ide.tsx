"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Code2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { isDriveIdeImportSupported } from "@/lib/ide-drive-import";

interface DriveOpenInIdeMenuItemProps {
  file: {
    id: string;
    name: string;
    mimeType: string;
  };
}

export function DriveOpenInIdeMenuItem({ file }: DriveOpenInIdeMenuItemProps) {
  const router = useRouter();
  const [isImporting, setIsImporting] = useState(false);

  if (
    file.mimeType.includes("folder") ||
    !isDriveIdeImportSupported(file.name)
  ) {
    return null;
  }

  const handleOpenInIde = async () => {
    if (isImporting) return;
    setIsImporting(true);

    try {
      const response = await fetch("/api/ide/import-drive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId: file.id }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.file?.id) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : "Couldn't open this file in the IDE. Try again."
        );
      }

      toast.success(
        data.alreadyImported
          ? "Opened your existing IDE copy. Edits there don't sync back to Drive."
          : "Copied into your IDE workspace. Edits there don't sync back to Drive."
      );
      router.push(
        `/ide?file=${encodeURIComponent(data.file.id)}&source=drive`
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't open this file in the IDE. Try again."
      );
      setIsImporting(false);
    }
  };

  return (
    <DropdownMenuItem
      disabled={isImporting}
      onSelect={(event) => {
        event.preventDefault();
        void handleOpenInIde();
      }}
      className="cursor-pointer text-emerald-400 focus:bg-emerald-500/10 focus:text-emerald-400"
    >
      {isImporting ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <Code2 className="mr-2 h-4 w-4" />
      )}
      {isImporting ? "Opening in IDE..." : "Open in IDE"}
    </DropdownMenuItem>
  );
}
