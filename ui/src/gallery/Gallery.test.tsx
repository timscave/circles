import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, test } from "vitest";
import { routes } from "../routes";

test("the gallery is drawn", async () => {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/gallery"] })} />);
  await screen.findByRole("heading", { level: 1, name: "Gallery" });
  expect(screen.getAllByRole("region").length).toBeGreaterThan(2);
});
