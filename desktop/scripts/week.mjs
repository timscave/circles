/**
 * A week of his life in the window, told with the names that he sees there. It starts with nobody in
 * the address book. At its end the app is opened again, and everything is there.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";

export async function week({ open, quit, circles, book }) {
  const { app, page, complaints } = await open();
  const { keyboard } = page;
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const list = (name) => page.getByRole("list", { name, exact: true });
  const field = (name) => page.getByRole("dialog").getByLabel(new RegExp(`^${name}( optional)?$`));
  const go = (screen) =>
    page.getByRole("navigation", { name: "Screens" }).getByRole("link", { name: screen }).click();
  const pick = async (name, typed) => {
    await field(name).fill(typed);
    await page.getByRole("dialog").getByRole("listbox").getByRole("option").first().waitFor();
    await keyboard.press("Enter");
  };
  const save = async () => {
    await keyboard.press("Control+Enter");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  };

  // Monday. Nobody is there, and each screen says so. He adds two people.
  for (const [screen, said] of [
    ["Calendar", "There is nobody to meet yet."],
    ["Promises", "No promise is written down yet."],
    ["Threads", "You have started no thread yet."],
    ["People", "You have added nobody yet."],
    ["Organizations", "You have added no organization yet."],
    ["Network", "You have added nobody yet."],
    ["Today", "You know nobody here yet."],
  ]) {
    await go(screen);
    await page.getByText(said).waitFor();
  }
  await link("Add a person").click();
  await field("Name").fill("Lea Petit");
  await pick("Circles", "pers");
  await save();
  await page.getByText("Added Lea Petit.").waitFor();
  await go("People");
  await link("Add a person").click();
  await field("Name").fill("Tom Weiss");
  await pick("Circles", "peer");
  await button("+ A first conversation").click();
  await field("What was said").fill("He builds violins, and has one to sell.");
  await save();
  await list("People").getByRole("link", { name: "Tom Weiss" }).waitFor();

  // Tuesday. He talks to Lea, and promises her something for today.
  await keyboard.press("n");
  await pick("With", "lea");
  await field("What was said").fill("The bakery opens in March.");
  await button("+ A promise").click();
  await field("What").fill("Bring the book about rye");
  await field("For when").getByText("A day").click();
  await save();
  await go("Today");
  const due = list("Promises due this week");
  await due.getByText("Bring the book about rye").waitFor();

  // Wednesday. He brings the book, so the promise is kept.
  await due.getByRole("checkbox", { name: "Bring the book about rye" }).click();
  await go("Promises");
  await page.getByRole("radiogroup", { name: "Which promises" }).getByText("Kept").click();
  await list("You promised").getByText("Bring the book about rye").waitFor();

  // Thursday. He adds a bakery, and starts something there with both of them.
  await go("Organizations");
  await link("Add an organization").click();
  await field("Name").fill("Corner Bakery");
  await save();
  await list("Organizations").getByRole("link", { name: "Corner Bakery" }).waitFor();
  await go("Threads");
  await link("Start a thread").click();
  await field("What are you trying to land").fill("A concert in the bakery");
  await pick("With", "lea");
  await pick("With", "tom");
  await button("+ An organization").click();
  await pick("Name", "corner");
  await save();
  await link("A concert in the bakery").click();
  await link("Add an event").click();
  await field("What").fill("Rehearsal");
  await pick("With", "tom");
  await save();
  await list("Events").getByText("Rehearsal").waitFor();
  await go("Calendar");
  await page.getByRole("link", { name: /Rehearsal/ }).waitFor();

  // Friday. An agent of his records a call, and Today shows it while he looks.
  await link("Settings").click();
  await page.getByRole("link", { name: /^Agents/ }).click();
  await button("Add an agent").click();
  await field("Name").fill("Notes");
  await keyboard.press("Control+Enter");
  const key = await field("Its key").innerText();
  await button("Done").click();
  await go("Today");
  await record({ circles, book, key }, "log_conversation", {
    with: ["Tom Weiss"],
    how: "call",
    said: "The violin is sold.",
  });
  await list("Recorded by your agents").getByText("The violin is sold.").waitFor();
  await button("Mark all as checked").click();
  await list("Recorded by your agents").waitFor({ state: "detached" });

  // Saturday. The concert was a success. He finds the thread by its name, and closes it.
  await keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Search" }).getByRole("combobox").fill("concert");
  await page.getByRole("option", { name: /A concert in the bakery/ }).click();
  await button("Close the thread").click();
  await field("One line to remember").fill("Everyone asked for a second one.");
  await button("Close it").click();
  await page.getByText("Everyone asked for a second one.").waitFor();
  await quit(app);

  // Sunday. He opens the app again, and everything is there.
  const again = await open();
  const there = again.page;
  await there.getByRole("link", { name: /^People/ }).click();
  await there.getByRole("link", { name: "Tom Weiss" }).click();
  await there.getByText("The violin is sold.").waitFor();
  await there.getByText("He builds violins, and has one to sell.").waitFor();
  await there.getByRole("link", { name: "Threads" }).click();
  await there.getByRole("radiogroup").getByText("Closed").click();
  await there.getByRole("link", { name: "A concert in the bakery" }).click();
  await there.getByText("Everyone asked for a second one.").waitFor();
  await there.getByRole("link", { name: "Corner Bakery" }).waitFor();
  await there.getByRole("list", { name: "Events" }).getByText("Rehearsal").waitFor();
  await there.getByRole("link", { name: "Lea Petit" }).click();
  await there.getByText("The bakery opens in March.").waitFor();
  assert.deepEqual([...complaints, ...again.complaints], []);
  await quit(again.app);
  console.log("smoke: a week of his life fits in, and is there when the app is opened again");
}

/** An agent as he sets it up: it runs `circles mcp` with its key, and calls one tool. */
async function record({ circles, book, key }, name, input) {
  const agent = spawn(circles, ["mcp"], {
    env: { ...process.env, CIRCLES_DATA_DIR: book, CIRCLES_KEY: key },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const say = (message) => agent.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const about = { name: "week", version: "1" };
  const params = { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: about };
  say({ id: 1, method: "initialize", params });
  say({ method: "notifications/initialized" });
  say({ id: 2, method: "tools/call", params: { name, arguments: input } });
  let answer;
  for await (const line of createInterface({ input: agent.stdout })) {
    answer = JSON.parse(line);
    if (answer.id === 2) break;
  }
  assert(answer?.result && !answer.result.isError, JSON.stringify(answer));
  agent.stdin.end();
  await once(agent, "exit");
}
