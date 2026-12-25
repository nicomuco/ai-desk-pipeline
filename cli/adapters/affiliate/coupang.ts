import type { LinkItem } from "../../lib/types.ts";
import type { AffiliateAdapter, AffiliateProductResult } from "./types.ts";

const APPROVAL_NOTICE =
  "쿠팡 파트너스 API는 누적 판매금액 15만 원 달성(최종 승인) 이후에만 발급·사용할 수 있습니다. 초기에는 data/links.yaml에 수동 링크로 등록해 주세요.";

export class CoupangAffiliateAdapter implements AffiliateAdapter {
  readonly provider = "coupang";

  async searchProducts(_query: string): Promise<AffiliateProductResult[]> {
    throw new Error(APPROVAL_NOTICE);
  }

  async syncLinks(_existing: LinkItem[]): Promise<LinkItem[]> {
    throw new Error(APPROVAL_NOTICE);
  }
}
