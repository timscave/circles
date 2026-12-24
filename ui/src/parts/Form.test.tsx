import { fireEvent, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { With } from "../gallery/Fields";
import { draw } from "../test/page";
import { Dialog, FormPart, SidePanel } from "./Form";
import { TextArea, TextField } from "./TextField";

function setUp(props: { readonly disabled?: boolean } = {}) {
  const close = vi.fn();
  const submit = vi.fn();
  const { user } = draw(
    <SidePanel
      title="Log a conversation"
      submit="Save"
      onClose={close}
      onSubmit={submit}
      disabled={props.disabled}
      error="It was not saved. Try again."
    >
      <TextField label="Where" value="" onChange={() => {}} />
      <With />
      <TextArea label="What was said" value="" onChange={() => {}} autoFocus />
    </SidePanel>,
  );
  return { user, close, submit };
}

test("a panel is a dialog by its title, and starts in the field that asks for it", () => {
  setUp();
  const panel = screen.getByRole<HTMLDialogElement>("dialog", { name: "Log a conversation" });
  expect(panel.open).toBe(true);
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "What was said" }));
  expect(screen.getByRole("alert").textContent).toBe("It was not saved. Try again.");
});

test("Ctrl Enter saves from any field, and Enter alone does not", async () => {
  const { user, submit } = setUp();
  await user.click(screen.getByRole("textbox", { name: "Where" }));
  await user.keyboard("{Enter}");
  expect(submit).not.toHaveBeenCalled();
  await user.keyboard("{Control>}{Enter}{/Control}");
  expect(submit).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("textbox", { name: "What was said" }));
  await user.keyboard("{Control>}{Enter}{/Control}");
  expect(submit).toHaveBeenCalledTimes(2);
});

test("Ctrl Enter saves while suggestions are open, and takes none of them", async () => {
  const { user, submit } = setUp();
  await user.click(screen.getByRole("combobox", { name: "With" }));
  await user.keyboard("no{Control>}{Enter}{/Control}");
  expect(submit).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "Remove Nora Blum" })).toBeNull();
});

test("nothing is sent while something is missing", async () => {
  const { user, submit } = setUp({ disabled: true });
  await user.keyboard("{Control>}{Enter}{/Control}");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(submit).not.toHaveBeenCalled();
});

test("one Esc closes it once, however often the browser says it", () => {
  const { close } = setUp();
  const panel = screen.getByRole<HTMLDialogElement>("dialog");
  fireEvent(panel, new Event("cancel", { cancelable: true }));
  fireEvent(panel, new Event("cancel", { cancelable: true }));
  panel.close();
  fireEvent(panel, new Event("close"));
  expect(close).toHaveBeenCalledTimes(1);
});

test("Esc, the cross and Cancel close it", async () => {
  const { user, close } = setUp();
  // The browser says `cancel` for Esc.
  const cancel = new Event("cancel", { cancelable: true });
  fireEvent(screen.getByRole("dialog"), cancel);
  expect(cancel.defaultPrevented).toBe(true);
  expect(close).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "Close" }));
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(close).toHaveBeenCalledTimes(3);
});

test("a question with no field starts on Cancel", async () => {
  const remove = vi.fn();
  const close = vi.fn();
  const { user } = draw(
    <Dialog title="Delete Lea Petit" submit="Delete" danger onClose={close} onSubmit={remove}>
      <p>The conversations with Lea are deleted too.</p>
    </Dialog>,
  );
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  await user.keyboard("{Enter}");
  expect(close).toHaveBeenCalledOnce();
  expect(remove).not.toHaveBeenCalled();
  await user.tab();
  await user.keyboard("{Enter}");
  expect(remove).toHaveBeenCalledOnce();
});

test("a further part of a form can be taken out again", async () => {
  const remove = vi.fn();
  const { user } = draw(
    <FormPart title="A promise" onRemove={remove}>
      <p>What</p>
    </FormPart>,
  );
  expect(screen.getByRole("region", { name: "A promise" })).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Remove: A promise" }));
  expect(remove).toHaveBeenCalledOnce();
});
