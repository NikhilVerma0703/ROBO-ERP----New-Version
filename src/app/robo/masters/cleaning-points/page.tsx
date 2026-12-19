import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { MastersNav } from "@/components/robo/masters/MastersNav";
import { masterListsOnly } from "../access";
import { CleaningPointsMaster } from "@/components/robo/masters/CleaningPointsMaster";
import { mayManageCleaning } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cleaning Inspection/Points | Pacific ERP" };

/** Master Lists → Cleaning Inspection/Points (CR-012): what the Cleaning page is made of. */
export default async function RoboCleaningPointsPage() {
  await masterListsOnly();
  return (
    <Shell>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Cleaning Inspection/Points</h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-500">
          The cleaning points of the Cleaning section, under their Robo. A change here shows on the Cleaning page at once.
        </p>
      </div>
      <MastersNav active="cleaning-points" />
      <CleaningPointsMaster canEdit={await mayManageCleaning()} />
    </Shell>
  );
}
