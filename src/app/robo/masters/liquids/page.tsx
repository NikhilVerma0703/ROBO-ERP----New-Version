import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { MastersNav } from "@/components/robo/masters/MastersNav";
import { MasterPageHead } from "@/components/robo/masters/mastersParts";
import { masterListsOnly } from "../access";
import { SimpleListMaster } from "@/components/robo/masters/SimpleListMaster";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Liquids | Pacific ERP" };

export default async function RoboLiquidsPage() {
  await masterListsOnly();
  return (
    <Shell>
      <MasterPageHead icon="liquids" title="Liquids">
        Master list of robo liquids used in batch recipes.
      </MasterPageHead>
      <MastersNav active="liquids" />
      <SimpleListMaster endpoint="liquids" emptyText="No liquids yet." />
    </Shell>
  );
}
