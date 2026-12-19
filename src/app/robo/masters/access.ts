import { redirect } from "next/navigation";
import { mayOpenMasterLists } from "@/lib/rbac";

/**
 * Master Lists is the Robo Incharge's and above (CR-013). A login without the
 * right that types the address is sent to Slab Entry. Called first in EVERY page
 * here, not once in a layout: a layout is not run again when only the page
 * below it is asked for.
 */
export async function masterListsOnly(): Promise<void> {
  if (!(await mayOpenMasterLists())) redirect("/robo");
}
