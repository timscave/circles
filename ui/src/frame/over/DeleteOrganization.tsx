import { useLocation, useNavigate } from "react-router";
import { Dialog } from "../../parts/Form";
import { type OrganizationView, useWrite } from "../../store";
import { organizationAt } from "../addresses";

interface DeleteOrganizationProps {
  readonly organization: OrganizationView;
  readonly onClose: () => void;
  readonly onDeleted: () => void;
}

/** Asks once, and says what goes and what stays. */
export function DeleteOrganization(props: DeleteOrganizationProps) {
  const { organization, onClose, onDeleted } = props;
  const { id, name, here, before, threads } = organization;
  const run = useWrite();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const hasPeople = here.length + before.length > 0;

  const remove = async () => {
    // Its own page goes with it.
    if (pathname === organizationAt(id)) await navigate("/organizations", { replace: true });
    else onDeleted();
    run("delete_organization", { organization: id });
  };
  return (
    <Dialog title={`Delete ${name}?`} submit="Delete" danger onClose={onClose} onSubmit={remove}>
      <p>Its page goes, with what you wrote down about it.</p>
      {hasPeople && (
        <p>
          Its people stay, with their conversations and promises. Their roles keep the name {name}.
        </p>
      )}
      {threads.length > 0 && <p>Its threads stay too, and no longer name it.</p>}
    </Dialog>
  );
}
