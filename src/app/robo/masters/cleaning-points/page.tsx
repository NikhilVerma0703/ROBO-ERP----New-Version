import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { MastersNav } from "@/components/robo/masters/MastersNav";
import { MasterPageHead } from "@/components/robo/masters/mastersParts";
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
      <MasterPageHead icon="cleaning-points" title="Cleaning Inspection/Points">
        The cleaning points of the Cleaning section, under their Robo. A change here shows on the Cleaning page at once.
      </MasterPageHead>
      <MastersNav active="cleaning-points" />
      <CleaningPointsMaster canEdit={await mayManageCleaning()} />
    </Shell>
  );
}
