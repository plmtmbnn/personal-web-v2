import { getBlogsStatic } from "@/features/blog/data";
import { SITE } from "@/lib/shared/constants";

export const revalidate = 3600;

function cdata(value: string): string {
	return `<![CDATA[${value.replace(/\]\]>/g, "]]]]><![CDATA[>")}]]>`;
}

export async function GET(): Promise<Response> {
	const posts = (await getBlogsStatic())
		.filter((post) => !post.is_private && post.published)
		.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

	const items = posts
		.map((post) => {
			const link = `${SITE.url}/blog/${post.slug}`;
			const pubDate = Number.isFinite(Date.parse(post.date))
				? new Date(post.date).toUTCString()
				: new Date().toUTCString();
			return `  <item>
    <title>${cdata(post.title)}</title>
    <link>${link}</link>
    <description>${cdata(post.description || "")}</description>
    <pubDate>${pubDate}</pubDate>
    <guid isPermaLink="true">${link}</guid>
  </item>`;
		})
		.join("\n");

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${cdata(SITE.name)}</title>
  <link>${SITE.url}/blog</link>
  <description>${cdata(SITE.description)}</description>
  <language>en-us</language>
  <atom:link href="${SITE.url}/feed.xml" rel="self" type="application/rss+xml" />
${items}
</channel>
</rss>`;

	return new Response(xml, {
		headers: {
			"Content-Type": "application/rss+xml; charset=utf-8",
			"Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
		},
	});
}
