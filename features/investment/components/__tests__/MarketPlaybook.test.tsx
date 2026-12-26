import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { getSizingMandate } from "../../lib/engine/sizing";
import MarketPlaybook from "../MarketPlaybook";
import { PLAYBOOK_SCRIPTS } from "../../data/playbooks";

describe("MarketPlaybook Component", () => {
	it("renders both IHSG and Crypto playbooks", () => {
		const mockPlaybooks = {
			ihsg: PLAYBOOK_SCRIPTS.IHSG.defensive,
			crypto: {
				...PLAYBOOK_SCRIPTS.Crypto.risk_on,
				mandate: getSizingMandate("risk_on"),
			},
		};

		const { container } = render(<MarketPlaybook playbooks={mockPlaybooks} />);

		expect(container.textContent).toContain("Trade plans");
		expect(container.textContent).toContain("IHSG plan");
		expect(container.textContent).toContain("Crypto plan");

		// Posture and headlines
		expect(container.textContent).toContain(
			PLAYBOOK_SCRIPTS.IHSG.defensive.posture,
		);
		expect(container.textContent).toContain(
			PLAYBOOK_SCRIPTS.Crypto.risk_on.posture,
		);

		// Tactical Dos & Avoids
		expect(container.textContent).toContain("Actions");
		expect(container.textContent).toContain("Avoid");
	});

	it("renders predetermined tranche accumulation plan when provided", () => {
		const mockPlaybooks = {
			ihsg: PLAYBOOK_SCRIPTS.IHSG.stress,
			crypto: PLAYBOOK_SCRIPTS.Crypto.stress,
		};

		const { container } = render(<MarketPlaybook playbooks={mockPlaybooks} />);

		expect(container.textContent).toContain("Tranche plan");
	});

	it("keeps new entries closed without a final mandate even with favorable scores", () => {
		const mockPlaybooks = {
			ihsg: PLAYBOOK_SCRIPTS.IHSG.defensive,
			crypto: PLAYBOOK_SCRIPTS.Crypto.defensive,
		};

		const { container } = render(<MarketPlaybook playbooks={mockPlaybooks} />);

		expect(container.textContent).toContain("New swing entries paused");
		expect(container.textContent).toContain(
			"Exits and risk reduction remain available.",
		);
	});

	it("does not depend on raw volatility inputs on the playbook component", () => {
		const mockPlaybooks = {
			ihsg: PLAYBOOK_SCRIPTS.IHSG.risk_on,
			crypto: {
				...PLAYBOOK_SCRIPTS.Crypto.risk_on,
				mandate: getSizingMandate("risk_on"),
			},
		};

		const { container } = render(<MarketPlaybook playbooks={mockPlaybooks} />);

		expect(container.textContent).not.toContain("Widen stop-losses");
		expect(container.textContent).toContain("1% of trading bucket");
	});
});
