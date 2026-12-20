import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../app/App";

describe("Phase 0 — Web foundation", () => {
  it("renders CafeFlow SaaS foundation view", () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText("CafeFlow SaaS")).toBeInTheDocument();
  });
});
