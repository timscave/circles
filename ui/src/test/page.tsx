import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router";

function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}

/**
 * Draws something that may hold links. `address()` says where a link led.
 *
 * The test library drops the space before a count or "optional" in a name, where the browser keeps
 * it: such a name is looked for as `/^People ?3$/`.
 */
export function draw(what: ReactNode) {
  const user = userEvent.setup();
  const page = render(
    <MemoryRouter>
      {what}
      <Address />
    </MemoryRouter>,
  );
  return { user, page, address: () => page.getByTestId("address").textContent };
}
