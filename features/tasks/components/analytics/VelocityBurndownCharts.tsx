"use client";

import { useState, useEffect, useTransition } from "react";
import { BarChart3, TrendingDown } from "lucide-react";
import { getVelocityAndBurndownData } from "../../actions/analytics";

interface VelocityBurndownChartsProps {
	period?: "week" | "month";
}

export default function VelocityBurndownCharts({
	period: propPeriod,
}: VelocityBurndownChartsProps) {
	const [Recharts, setRecharts] = useState<any>(null);
	const [localPeriod, setLocalPeriod] = useState<"week" | "month">("week");
	const period = propPeriod || localPeriod;
	const [data, setData] = useState<any>(null);
	const [isPending, startTransition] = useTransition();

	useEffect(() => {
		// Load recharts dynamically to reduce bundle size
		import("recharts").then((mod) => {
			setRecharts(mod);
		});
	}, []);

	useEffect(() => {
		const fetchData = () => {
			startTransition(async () => {
				try {
					const res = await getVelocityAndBurndownData(period);
					setData(res);
				} catch (err) {
					console.error("Failed to fetch velocity and burndown data:", err);
				}
			});
		};
		fetchData();
	}, [period]);

	if (!Recharts) {
		return (
			<div className="h-64 rounded-2xl border border-slate-100 bg-slate-100/70 animate-pulse" />
		);
	}

	const CustomTooltip = ({ active, payload, label }: any) => {
		if (active && payload?.length) {
			return (
				<div className="bg-slate-900 border border-slate-800 p-3 rounded-xl shadow-xl text-white text-xs space-y-1.5 font-sans">
					<p className="font-bold text-slate-300 uppercase tracking-wider">
						{label}
					</p>
					{payload.map((pld: any) => (
						<div key={pld.name} className="flex items-center gap-2">
							<span
								className="w-1.5 h-1.5 rounded-full"
								style={{ backgroundColor: pld.color }}
							/>
							<span className="font-semibold text-slate-200">{pld.name}:</span>
							<span className="font-bold tabular-nums">{pld.value}</span>
						</div>
					))}
				</div>
			);
		}
		return null;
	};

	return (
		<div className="space-y-8">
			{/* Header with Control */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
				<div>
					<h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
						<BarChart3 className="w-4 h-4 text-indigo-600" />
						Velocity & Burndown
					</h3>
					<p className="text-[11px] text-slate-600 font-semibold uppercase tracking-wider mt-0.5">
						Completion pace vs. target scope
					</p>
				</div>

				{!propPeriod && (
					<div className="flex items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/80 self-start sm:self-auto">
						{(["week", "month"] as const).map((p) => (
							<button
								key={p}
								type="button"
								onClick={() => setLocalPeriod(p)}
								aria-pressed={period === p}
								className={`min-h-11 px-3 py-1.5 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
									period === p
										? "bg-white text-slate-900 shadow-xs border border-slate-200/80"
										: "text-slate-600 hover:text-slate-950 hover:bg-slate-50"
								}`}
							>
								{p === "week" ? "Last 7 Days" : "Last 30 Days"}
							</button>
						))}
					</div>
				)}
			</div>

			{isPending || !data ? (
				<div className="h-64 rounded-2xl border border-slate-100 bg-slate-100/70 animate-pulse" />
			) : (
				<div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
					{/* Velocity Chart */}
					<div className="bg-white border border-slate-200/80 rounded-[2.5rem] p-6 shadow-xl shadow-slate-200/50 flex flex-col justify-between">
						<div className="mb-4">
							<h4 className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">
								Operational Velocity
							</h4>
							<p className="text-[9.5px] text-slate-500 font-bold uppercase tracking-wider mt-0.5">
								Objectives completed & active duration
							</p>
						</div>

						<div className="h-60 w-full">
							<Recharts.ResponsiveContainer width="100%" height="100%">
								<Recharts.BarChart
									data={data.velocity}
									margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
								>
									<defs>
										<linearGradient id="colorTasks" x1="0" y1="0" x2="0" y2="1">
											<stop offset="5%" stopColor="#10b981" stopOpacity={0.8} />
											<stop
												offset="95%"
												stopColor="#10b981"
												stopOpacity={0.2}
											/>
										</linearGradient>
									</defs>
									<Recharts.CartesianGrid
										strokeDasharray="3 3"
										vertical={false}
										stroke="#f1f5f9"
									/>
									<Recharts.XAxis
										dataKey="date"
										tick={{ fontSize: 9, fontWeight: 700, fill: "#64748b" }}
										axisLine={false}
										tickLine={false}
									/>
									<Recharts.YAxis
										yAxisId="left"
										tick={{ fontSize: 9, fontWeight: 700, fill: "#64748b" }}
										axisLine={false}
										tickLine={false}
										allowDecimals={false}
									/>
									<Recharts.YAxis
										yAxisId="right"
										orientation="right"
										tick={{ fontSize: 9, fontWeight: 700, fill: "#64748b" }}
										axisLine={false}
										tickLine={false}
										allowDecimals={false}
									/>
									<Recharts.Tooltip
										content={<CustomTooltip />}
										cursor={{ fill: "#f8fafc" }}
									/>
									<Recharts.Legend
										verticalAlign="top"
										height={36}
										iconSize={8}
										formatter={(value: string) => (
											<span className="text-[9.5px] font-bold uppercase text-slate-600 tracking-wider">
												{value}
											</span>
										)}
									/>
									<Recharts.Bar
										yAxisId="left"
										dataKey="completedCount"
										name="Tasks Done"
										fill="url(#colorTasks)"
										radius={[4, 4, 0, 0]}
									/>
									<Recharts.Line
										yAxisId="right"
										type="monotone"
										dataKey="effortMinutes"
										name="Effort (Min)"
										stroke="#8b5cf6"
										strokeWidth={2.5}
										dot={{ r: 3, strokeWidth: 2 }}
										activeDot={{ r: 5 }}
									/>
								</Recharts.BarChart>
							</Recharts.ResponsiveContainer>
						</div>
					</div>

					{/* Burndown Chart */}
					<div className="bg-white border border-slate-200/80 rounded-[2.5rem] p-6 shadow-xl shadow-slate-200/50 flex flex-col justify-between">
						<div className="mb-4">
							<h4 className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
								<TrendingDown className="w-4 h-4 text-emerald-600" />
								Task Burndown
							</h4>
							<p className="text-[9.5px] text-slate-500 font-bold uppercase tracking-wider mt-0.5">
								Burn rate vs. ideal progression target ({data.totalScope} total)
							</p>
						</div>

						<div className="h-60 w-full">
							<Recharts.ResponsiveContainer width="100%" height="100%">
								<Recharts.LineChart
									data={data.burndown}
									margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
								>
									<Recharts.CartesianGrid
										strokeDasharray="3 3"
										vertical={false}
										stroke="#f1f5f9"
									/>
									<Recharts.XAxis
										dataKey="date"
										tick={{ fontSize: 9, fontWeight: 700, fill: "#64748b" }}
										axisLine={false}
										tickLine={false}
									/>
									<Recharts.YAxis
										tick={{ fontSize: 9, fontWeight: 700, fill: "#64748b" }}
										axisLine={false}
										tickLine={false}
										allowDecimals={false}
									/>
									<Recharts.Tooltip content={<CustomTooltip />} />
									<Recharts.Legend
										verticalAlign="top"
										height={36}
										iconSize={8}
										formatter={(value: string) => (
											<span className="text-[9.5px] font-bold uppercase text-slate-600 tracking-wider">
												{value}
											</span>
										)}
									/>
									<Recharts.Line
										type="monotone"
										dataKey="idealRemaining"
										name="Ideal Burn"
										stroke="#94a3b8"
										strokeDasharray="5 5"
										strokeWidth={1.5}
										dot={false}
									/>
									<Recharts.Line
										type="stepAfter"
										dataKey="actualRemaining"
										name="Actual Burn"
										stroke="#10b981"
										strokeWidth={2.5}
										dot={{ r: 4, fill: "#10b981" }}
										activeDot={{ r: 6, fill: "#10b981" }}
									/>
								</Recharts.LineChart>
							</Recharts.ResponsiveContainer>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
