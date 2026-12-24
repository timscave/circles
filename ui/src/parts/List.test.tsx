import { screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { draw } from "../test/page";
import { Button } from "./Button";
import { PromiseBox } from "./Checkbox";
import { Line, LineLink } from "./Line";
import { List } from "./List";

const NAMES = ["Lea Petit", "Tom Weiss", "Nora Blum"];
const focused = () => document.activeElement?.textContent || document.activeElement?.ariaLabel;

function Lines({ names = NAMES, press = () => {} }: { names?: string[]; press?: () => void }) {
  return (
    <>
      <List label="To contact">
        {names.map((name) => (
          <Line
            key={name}
            lead={<PromiseBox label={`Keep ${name}`} state="open" onChange={() => {}} />}
            tail="today"
            actions={<Button onClick={press}>Wait a week</Button>}
          >
            <LineLink to={`/people/${name.slice(0, 3)}`}>{name}</LineLink>
          </Line>
        ))}
      </List>
      <button type="button">After</button>
    </>
  );
}

test("the arrows, Home and End walk the lines, and Enter opens one", async () => {
  const { user, address } = draw(<Lines />);
  expect(screen.getByRole("list", { name: "To contact" })).toBeDefined();
  await user.click(screen.getByRole("checkbox", { name: "Keep Lea Petit" }));
  await user.keyboard("{ArrowDown}");
  expect(focused()).toBe("Tom Weiss");
  await user.keyboard("{End}");
  expect(focused()).toBe("Nora Blum");
  await user.keyboard("{ArrowDown}");
  expect(focused()).toBe("Nora Blum");
  await user.keyboard("{Home}{ArrowDown}{Enter}");
  expect(address()).toBe("/people/Tom");
});

test("Tab goes through the box, the name and the buttons of one line, then past the list", async () => {
  const press = vi.fn();
  const { user } = draw(<Lines press={press} />);
  await user.tab();
  expect(focused()).toBe("Keep Lea Petit");
  await user.tab();
  expect(focused()).toBe("Lea Petit");
  await user.keyboard("{ArrowDown}");
  await user.tab();
  expect(focused()).toBe("Wait a week");
  await user.keyboard("{Enter}");
  expect(press).toHaveBeenCalledOnce();
  await user.tab();
  expect(focused()).toBe("After");
  // Coming back lands in the line it left.
  await user.tab({ shift: true });
  await user.tab({ shift: true });
  expect(focused()).toBe("Tom Weiss");
});

test("when the line with the tab stop goes, the first one has it", async () => {
  function Changing() {
    const [names, setNames] = useState(NAMES);
    return (
      <>
        <Lines names={names} />
        <button type="button" onClick={() => setNames(["Tom Weiss", "Nora Blum"])}>
          Take out
        </button>
      </>
    );
  }
  const { user } = draw(<Changing />);
  await user.click(screen.getByRole("button", { name: "Take out" }));
  const stops = screen.getAllByRole("link").map((link) => link.tabIndex);
  expect(stops).toEqual([0, -1]);
});
