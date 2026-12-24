import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { classes } from "./classes";
import { Icon, type IconName } from "./Icon";
import "./Button.css";

interface Look {
  /**
   * `outline` is the usual one, and `main` the ink one, once to a screen or a form. `quiet` is an
   * underlined word, `delete` a word in rust, and `danger` the button that does delete. `add` opens
   * a further part of a form.
   */
  readonly look?: "outline" | "main" | "quiet" | "delete" | "danger" | "add";
  /** In a line, a card or a heading. */
  readonly small?: boolean;
  readonly icon?: IconName;
  readonly children: ReactNode;
}

const styled = ({ look = "outline", small }: Omit<Look, "children">) =>
  classes("button", `button-${look}`, small && "small");

type ButtonProps = Look & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">;

export function Button({ look, small, icon, children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={styled({ look, small })}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </button>
  );
}

/** The same for what has an address: a panel, a screen, a mail. */
export function LinkButton(props: Look & Omit<LinkProps, "className">) {
  const { look, small, icon, children, ...rest } = props;
  return (
    <Link {...rest} className={styled({ look, small })}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </Link>
  );
}

/** A name in a text that leads to its page. */
export function TextLink({ to, children }: { readonly to: string; readonly children: ReactNode }) {
  return (
    <Link to={to} className="text-link">
      {children}
    </Link>
  );
}

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> {
  readonly icon: IconName;
  readonly size?: number;
  /** Its name for a screen reader. */
  readonly label: string;
}

export function IconButton({ icon, size = 15, label, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} {...rest} className="icon-button">
      <Icon name={icon} size={size} />
    </button>
  );
}
