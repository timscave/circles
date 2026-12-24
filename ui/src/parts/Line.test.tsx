import { act, fireEvent, render, screen } from "@testing-library/react";
import { Profiler } from "react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { expect, test } from "vitest";
import { LineLink } from "./Line";

function setUp() {
  let drawn = 0;
  const links = (
    <Profiler id="link" onRender={() => (drawn += 1)}>
      <LineLink to="/people/12">Ada Marsh</LineLink>
    </Profiler>
  );
  const element = (
    <>
      {links}
      <Outlet />
    </>
  );
  const router = createMemoryRouter([{ path: "*", element }], { initialEntries: ["/people"] });
  render(<RouterProvider router={router} />);
  return { router, link: screen.getByRole("link"), drawn: () => drawn };
}

test("a line leads to its page, and is not drawn again when the address changes", async () => {
  const { router, link, drawn } = setUp();
  await act(() => router.navigate("/people?filter=a", { replace: true }));
  expect(drawn()).toBe(1);
  await act(async () => void fireEvent.click(link));
  expect(router.state.location.pathname).toBe("/people/12");
  await act(() => router.navigate(-1));
  expect(router.state.location.search).toBe("?filter=a");
});

test("the browser has the address, and opens it elsewhere with a key or another button", () => {
  const { router, link } = setUp();
  expect(link.getAttribute("href")).toBe("/people/12");
  for (const how of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
    // True when nothing kept the browser from doing it.
    expect(fireEvent.click(link, how)).toBe(true);
  }
  expect(router.state.location.pathname).toBe("/people");
});
