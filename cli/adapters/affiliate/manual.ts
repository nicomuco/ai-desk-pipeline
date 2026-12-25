import type { LinkItem } from "../../lib/types.ts";
import type { AffiliateAdapter, AffiliateProductResult } from "./types.ts";

export class ManualAffiliateAdapter implements AffiliateAdapter {
  readonly provider = "manual";

  async searchProducts(_query: string): Promise<AffiliateProductResult[]> {
    return [];
  }

  async syncLinks(existing: LinkItem[]): Promise<LinkItem[]> {
    return existing;
  }
}
