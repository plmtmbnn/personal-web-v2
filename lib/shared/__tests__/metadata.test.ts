import { describe, expect, it } from "vitest";
import {
	createBlogMetadata,
	createMetadata,
	serializeJsonLd,
} from "../metadata";
import { SITE, SEO } from "../constants";

describe("createMetadata titles", () => {
	it("preserves the root layout's fallback and child title template", () => {
		expect(createMetadata().title).toEqual({
			default: SITE.name,
			template: SEO.titleTemplate,
		});
	});

	it.each(["Liverpool FC | Matchday Hub", "Running Performance"])(
		"uses the supplied %s title without inheriting another brand suffix",
		(title) => {
			const metadata = createMetadata({ title });
			const expected = `${title} | ${SITE.name}`;
			expect(metadata.title).toEqual({ absolute: expected });
			expect(metadata.openGraph?.title).toBe(expected);
			expect(metadata.twitter?.title).toBe(expected);
		},
	);

	it.each([SITE.name, `Contact | ${SITE.name}`])(
		"does not append the brand to an already branded title: %s",
		(title) => {
			const metadata = createMetadata({ title });
			expect(metadata.title).toEqual({ absolute: title });
			expect(metadata.openGraph?.title).toBe(title);
			expect(metadata.twitter?.title).toBe(title);
		},
	);

	it("uses the article title through the blog metadata helper", () => {
		expect(
			createBlogMetadata({
				title: "A running journal",
				description: "Training notes",
				slug: "running-journal",
				publishedTime: "2026-12-01T00:00:00Z",
			}).title,
		).toEqual({ absolute: `A running journal | ${SITE.name}` });
	});
});

describe("serializeJsonLd", () => {
	it("keeps JSON data while preventing a script end tag", () => {
		const payload = { headline: '</script><script>alert("x")</script>' };
		const serialized = serializeJsonLd(payload);
		expect(serialized).not.toContain("<");
		expect(JSON.parse(serialized)).toEqual(payload);
	});
});
