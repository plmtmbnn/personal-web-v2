import { getImageProps } from "next/image";

export default function HomeBackground() {
	const common = {
		alt: "",
		fill: true,
		sizes: "100vw",
		priority: true,
	} as const;

	const {
		props: { srcSet: desktop },
	} = getImageProps({
		...common,
		src: "/home/home-bg-desktop-view.webp",
	});

	const { props: mobileProps } = getImageProps({
		...common,
		src: "/home/home-bg-mobile-view.webp",
	});

	return (
		<div
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-slate-50 select-none"
		>
			<picture>
				<source media="(min-width: 1024px)" srcSet={desktop} />
				<img
					{...mobileProps}
					alt=""
					className="h-full w-full object-cover object-center"
				/>
			</picture>
			<div className="absolute inset-0 bg-white/80" />
		</div>
	);
}
