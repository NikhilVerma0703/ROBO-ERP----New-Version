import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { MastersNav } from "@/components/robo/masters/MastersNav";
import { MasterPageHead } from "@/components/robo/masters/mastersParts";
import { masterListsOnly } from "../access";
import { SimpleListMaster } from "@/components/robo/masters/SimpleListMaster";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Powders | Pacific ERP" };

export default async function RoboPowdersPage() {
  await masterListsOnly();
  return (
    <Shell>
      <MasterPageHead icon="powders" title="Powders">
        Master list of robo powders used in batch recipes.
      </MasterPageHead>
      <MastersNav active="powders" />
      <SimpleListMaster endpoint="powders" emptyText="No powders yet." />
    </Shell>
  );
}
