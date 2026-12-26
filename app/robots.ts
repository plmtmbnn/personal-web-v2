import type { MetadataRoute } from "next";
import { SITE } from "@/lib/shared/constants";

export default function robots(): MetadataRoute.Robots {
	return {
		rules: {
			userAgent: "*",
			allow: "/",
			disallow: [
				"/private/",
				"/admin/",
				"/utils/stock-explorer/admin",
				"/api/",
				"/tasks",
				"/login",
			],
		},
		sitemap: `${SITE.url}/sitemap.xml`,
	};
}
