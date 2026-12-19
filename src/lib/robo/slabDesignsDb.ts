/** The server half of slabDesigns.ts (CR-013): the names on the saved setups. */
import { prisma } from "@/lib/prisma";
import { matchDesign, uniqueDesignNames, type DesignMatch } from "./slabDesigns";

/** Every design name entered, newest first, kept apart by the page it came from.
 *  Two short columns of a table that holds one row per setup, so it is read whole. */
async function enteredDesigns(): Promise<{ regular: string[]; trial: string[] }> {
  const setups = await prisma.roboBatchRecipe.findMany({
    select: { designName: true, isTrial: true },
    orderBy: { createdAt: "desc" },
  });
  const of = (trial: boolean) => setups.filter((s) => s.isTrial === trial).map((s) => s.designName);
  return { regular: of(false), trial: of(true) };
}

/** The two dropdowns. */
export async function slabDesignNames(): Promise<{ regular: string[]; trial: string[] }> {
  const entered = await enteredDesigns();
  return { regular: uniqueDesignNames(entered.regular), trial: uniqueDesignNames(entered.trial) };
}

/** What the two filters stand for; null for one left empty. */
export async function resolveSlabDesigns(
  designName: string | null, trialDesignName: string | null,
): Promise<{ design: DesignMatch | null; trialDesign: DesignMatch | null }> {
  if (!designName?.trim() && !trialDesignName?.trim()) return { design: null, trialDesign: null };
  const entered = await enteredDesigns();
  return { design: matchDesign(designName, entered.regular), trialDesign: matchDesign(trialDesignName, entered.trial) };
}
