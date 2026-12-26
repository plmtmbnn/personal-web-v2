import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Calendar } from "lucide-react";
import type { BlogListItem } from "@/features/blog/data";
import {
	getCategoryStyles,
	getBlogImage,
	formatBlogDate,
	isConfiguredImageHost,
} from "@/features/blog/utils";

interface RelatedPostsProps {
	posts: BlogListItem[];
}

export default function RelatedPosts({ posts }: RelatedPostsProps) {
	if (!posts.length) return null;

	return (
		<section className="w-full mt-8" aria-label="More from the Journal">
			<div className="flex items-center gap-4 mb-6">
				<div className="flex-1 h-px bg-slate-200/80" />
				<h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
					More from the Journal
				</h2>
				<div className="flex-1 h-px bg-slate-200/80" />
			</div>

			<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
				{posts.map((post) => {
					const imageUrl = getBlogImage(post.image_url, post.id);
					return (
						<Link
							key={post.id}
							href={`/blog/${post.slug}`}
							className="group flex flex-col bg-white border border-slate-200/80 hover:border-slate-300 rounded-3xl overflow-hidden shadow-xs hover:shadow-md hover:-translate-y-1 transition-[transform,box-shadow,border-color] duration-300 !no-underline"
						>
							<div className="relative w-full aspect-[16/10] overflow-hidden bg-slate-100">
								<Image
									src={imageUrl}
									alt={post.title}
									fill
									loading="lazy"
									unoptimized={!isConfiguredImageHost(imageUrl)}
									className="object-cover group-hover:scale-105 transition-transform duration-500"
									sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
								/>
								<div className="absolute inset-0 bg-slate-950/10" />
								<div className="absolute top-3 left-3">
									<span
										className={`px-2.5 py-1 border text-[10px] font-bold uppercase tracking-wider rounded-lg ${getCategoryStyles(post.category)}`}
									>
										{post.category}
									</span>
								</div>
							</div>

							<div className="flex flex-col flex-1 p-5 gap-3">
								<h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-snug group-hover:text-indigo-600 transition-colors line-clamp-2">
									{post.title}
								</h3>

								{post.description && (
									<p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
										{post.description}
									</p>
								)}

								<div className="mt-auto flex items-center justify-between pt-3 border-t border-slate-100">
									<div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
										<Calendar className="w-3 h-3 shrink-0" />
										<span>{formatBlogDate(post.date, "short")}</span>
									</div>
									<span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
										{post.readTime}
									</span>
								</div>
							</div>

							<div className="px-5 pb-4 flex items-center gap-1 text-xs font-bold text-indigo-600 group-hover:gap-2 transition-[gap] duration-200">
								Read Article
								<ArrowRight className="w-3.5 h-3.5" />
							</div>
						</Link>
					);
				})}
			</div>
		</section>
	);
}
