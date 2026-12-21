import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerStudentSession } from "@/lib/auth-server";
import IdeWorkspace from "./IdeWorkspace";
import { IdeSettingsProvider } from "./ide-settings";
import "./ide.css";

export const metadata: Metadata = {
  title: "IDE - Chameleon",
  description: "Write and run Python, JavaScript, Java, R, C++, and notebooks directly in your browser.",
};

export const dynamic = "force-dynamic";

export default async function IdePage({
  searchParams,
}: {
  searchParams?: { file?: string; source?: string };
}) {
  const session = await getServerStudentSession();

  if (!session) {
    redirect("/auth/signin?next=%2Fide");
  }

  return (
    <IdeSettingsProvider>
      <IdeWorkspace
        userName={session.username ?? "Student"}
        initialFileId={searchParams?.file}
        openedFromDrive={searchParams?.source === "drive"}
      />
    </IdeSettingsProvider>
  );
}
