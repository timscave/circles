import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, test } from "vitest";
import { routes } from "../routes";

test("the gallery is drawn, and opens what stands over the page", async () => {
  const user = userEvent.setup();
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/gallery"] })} />);
  await screen.findByRole("heading", { level: 1, name: "Gallery" });
  const over = [
    ["Side panel", "dialog", "Cancel"],
    ["Dialog", "dialog", "Cancel"],
    ["Dialog that deletes", "dialog", "Cancel"],
    ["Notice with what went wrong", "alert", "Close"],
  ] as const;
  const alerts = screen.getAllByRole("alert").length;
  for (const [button, role, close] of over) {
    await user.click(screen.getByRole("button", { name: button }));
    const before = role === "alert" ? alerts : 0;
    expect(screen.getAllByRole(role)).toHaveLength(before + 1);
    await user.click(screen.getByRole("button", { name: close }));
    expect(screen.queryAllByRole(role)).toHaveLength(before);
  }
  await user.click(screen.getByRole("button", { name: "Notice" }));
  expect(screen.getByRole("status").textContent).toBe("Conversation with Lea saved. ");
  await user.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByRole("status").textContent).toBe("");
});
