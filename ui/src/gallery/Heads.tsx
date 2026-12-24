import { useState } from "react";
import { Breadcrumb } from "../parts/Breadcrumb";
import { Button, LinkButton, TextLink } from "../parts/Button";
import { EmptyState } from "../parts/EmptyState";
import { PageHeader } from "../parts/PageHeader";
import { Section as Part } from "../parts/Section";
import { Segmented } from "../parts/Segmented";
import { SortMenu } from "../parts/Select";
import { Tabs } from "../parts/Tabs";
import { FilterField } from "../parts/TextField";
import { Section } from "./Section";

const nothing = () => {};

export function Heads() {
  const [typed, setTyped] = useState("");
  const [sort, setSort] = useState<"talk" | "name" | "next">("talk");
  const [shown, setShown] = useState<"open" | "kept">("open");
  return (
    <>
      <Section name="Buttons">
        <Button look="main" icon="plus">
          Log a conversation
        </Button>
        <Button icon="open-link">Open Email</Button>
        <Button>Edit</Button>
        <Button small>Wait a week</Button>
        <Button small look="main">
          Save
        </Button>
        <Button disabled>Edit</Button>
        <Button look="add">+ A promise</Button>
        <Button look="quiet">Edit</Button>
        <Button look="delete">Delete</Button>
        <Button look="danger">Delete</Button>
        <LinkButton to="/gallery">Start a thread</LinkButton>
        <span>
          A baker at <TextLink to="/gallery">Corner Bakery</TextLink>
        </span>
      </Section>
      <Section name="Header with a filter and a sort" wide>
        <PageHeader title="People" note="42 people">
          <FilterField label="Filter by name or organization" value={typed} onChange={setTyped} />
          <SortMenu
            value={sort}
            onChange={setSort}
            options={[
              { id: "talk", name: "Last conversation" },
              { id: "name", name: "Name" },
              { id: "next", name: "Next contact" },
            ]}
          />
          <Button look="main" icon="plus">
            Add a person
          </Button>
        </PageHeader>
      </Section>
      <Section name="Header with counts" wide>
        <PageHeader
          title="Today"
          note="Thu 24 Dec 2026"
          figures={[
            { count: 1, words: "to meet" },
            { count: 2, words: "to contact" },
            { count: 7, words: "promises to keep" },
            { count: 5, words: "promised to you" },
          ]}
        />
      </Section>
      <Section name="Header of a circle, and of a choice" wide>
        <Breadcrumb trail={[{ name: "People", to: "/gallery" }, { name: "Workshop" }]} />
        <PageHeader title="Workshop" colour="teal" note="8 of 42 people · contact every 30 days">
          <Segmented
            label="Which promises"
            value={shown}
            onChange={setShown}
            options={[
              { id: "open", name: "Open", count: 12 },
              { id: "kept", name: "Kept", count: 23 },
            ]}
          />
        </PageHeader>
      </Section>
      <Section name="Tabs and a section" wide>
        <Tabs
          label="Sections"
          current="/gallery"
          tabs={[
            { name: "People", count: 3, to: "/gallery" },
            { name: "Conversations", count: 7, to: "/gallery?talks" },
            { name: "About Corner Bakery", to: "/gallery?about" },
          ]}
        />
        <Part
          title="People you know here"
          count={3}
          action={<Button small>Add</Button>}
          ruled={false}
        >
          <EmptyState
            title="You know nobody here yet."
            action={
              <Button look="main" icon="plus" onClick={nothing}>
                Add a person
              </Button>
            }
          >
            Someone you add with Corner Bakery as their organization shows up on this page.
          </EmptyState>
        </Part>
      </Section>
    </>
  );
}
