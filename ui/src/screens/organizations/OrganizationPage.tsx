import { useLocation, useParams } from "react-router";
import { organizationAt } from "../../frame/addresses";
import { useOver } from "../../frame/useOver";
import { ConversationList } from "../../lines/ConversationList";
import { LinkButton } from "../../parts/Button";
import { CardPage } from "../../parts/CardPage";
import { EmptyState } from "../../parts/EmptyState";
import { PageHeader } from "../../parts/PageHeader";
import { Tabs } from "../../parts/Tabs";
import { type OrganizationView, useRead } from "../../store";
import { AboutOrganization } from "./AboutOrganization";
import { OrganizationCard } from "./OrganizationCard";
import { PeopleThere } from "./PeopleThere";
import "./organizations.css";

const ORGANIZATIONS = { name: "Organizations", to: "/organizations" };

/** An organization: a card, and three tabs. */
export function OrganizationPage() {
  const { id } = useParams();
  // Another organization is another page: a form that was open does not stay.
  return <Page key={id} id={Number(id)} />;
}

function Page({ id }: { readonly id: number }) {
  const { data: organization } = useRead("get_organization", { organization: id });
  const { search } = useLocation();
  const { linkTo } = useOver();
  if (!organization) {
    return (
      <>
        <PageHeader title={ORGANIZATIONS.name} />
        <EmptyState
          title="This organization is not in your address book."
          action={<LinkButton to={ORGANIZATIONS.to}>See all of them</LinkButton>}
        />
      </>
    );
  }
  const { name, here, conversations_total } = organization;
  const kept = new URLSearchParams(search).get("tab");
  const tab = kept === "conversations" || kept === "about" ? kept : undefined;
  const tabs = [
    { name: "People", count: here.length, to: organizationAt(id) },
    {
      name: "Conversations",
      count: conversations_total,
      to: organizationAt(id, "conversations"),
    },
    { name: `About ${name}`, to: organizationAt(id, "about") },
  ];
  // With one person there, a conversation from here is with them.
  const [first, second] = here;
  const only = first && !second ? first : undefined;
  return (
    <CardPage
      trail={[ORGANIZATIONS, { name }]}
      actions={
        <>
          <LinkButton aria-label={`Edit ${name}`} {...linkTo("organization", { edit: id })}>
            Edit
          </LinkButton>
          <LinkButton icon="plus" {...linkTo("person", { organization: id })}>
            Add a person
          </LinkButton>
          <LinkButton
            look="main"
            icon="plus"
            aria-label={only && `Log a conversation with ${only.name}`}
            {...linkTo("log", only ? { with: [only.id] } : {})}
          >
            Log a conversation
          </LinkButton>
        </>
      }
      card={<OrganizationCard organization={organization} />}
    >
      <Tabs label="Sections" tabs={tabs} current={organizationAt(id, tab)} />
      <div className="organization-tab">
        {tab === "conversations" ? (
          <Conversations organization={organization} />
        ) : tab === "about" ? (
          <AboutOrganization organization={organization} />
        ) : (
          <PeopleThere organization={organization} />
        )}
      </div>
    </CardPage>
  );
}

function Conversations({ organization }: { readonly organization: OrganizationView }) {
  const { id, conversations_total } = organization;
  return conversations_total > 0 ? (
    <ConversationList organization={id} total={conversations_total} withPeople />
  ) : (
    <p className="section-empty">You have talked with nobody here yet.</p>
  );
}
