import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { CleaningClient } from "@/components/robo/cleaning/CleaningClient";
import { mayManageCleaning } from "@/lib/rbac";
import { CLEANING_HEADING } from "@/lib/robo/cleaning";
import { masterPoints } from "@/lib/robo/cleaningDb";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cleaning | Pacific ERP" };

/** Robo → Cleaning (CR-011): the daily cleaning check sheet, after production. */
export default async function RoboCleaningPage() {
  const [master, incharge] = await Promise.all([masterPoints(), mayManageCleaning()]);
  return (
    <Shell wide>
      <h1 className="mb-6 text-center text-2xl font-extrabold uppercase tracking-tight text-gray-900 sm:text-3xl xl:text-4xl">
        {CLEANING_HEADING}
      </h1>
      <CleaningClient master={master} incharge={incharge} />
    </Shell>
  );
}
