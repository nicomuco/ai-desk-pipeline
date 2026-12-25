import type { LinkItem } from "../../lib/types.ts";

export interface AffiliateProductResult {
  title: string;
  affiliateUrl: string;
  officialUrl: string;
  priceNote: string;
}

export interface AffiliateAdapter {
  readonly provider: string;
  searchProducts(query: string): Promise<AffiliateProductResult[]>;
  syncLinks(existing: LinkItem[]): Promise<LinkItem[]>;
}
