import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { getSiteData, withBase } from "../lib/site.ts";

export async function GET() {
  const { site } = getSiteData();
  const posts = (await getCollection("posts")).sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
  );

  const siteRoot = new URL(withBase("", site.base), site.siteUrl).toString();
  return rss({
    title: site.siteTitle,
    description: site.siteDescription,
    site: siteRoot,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: withBase(`posts/${post.data.slug}/`, site.base),
    })),
    customData: `<language>${site.locale}</language>`,
  });
}
