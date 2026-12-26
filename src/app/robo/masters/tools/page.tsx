import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { MastersNav } from "@/components/robo/masters/MastersNav";
import { MasterPageHead } from "@/components/robo/masters/mastersParts";
import { masterListsOnly } from "../access";
import { SimpleListMaster } from "@/components/robo/masters/SimpleListMaster";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tools | Pacific ERP" };

export default async function RoboToolsPage() {
  await masterListsOnly();
  return (
    <Shell>
      <MasterPageHead icon="tools" title="Tools">
        Master list of robo tools used in batch setup.
      </MasterPageHead>
      <MastersNav active="tools" />
      <SimpleListMaster endpoint="tools" emptyText="No tools yet." />
    </Shell>
  );
}
