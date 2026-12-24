import { useEffect, useState } from "react";
import type { Backups, Status } from "../api/generated";
import { LostConnection, refusal, send, whole } from "./server";

/** What only the owner asks of the server, about the address book as a file. */
async function ask<T>(method: "GET" | "POST", path: string): Promise<T> {
  const response = await send(path, { method });
  if (!response.ok) throw new Error((await refusal(response)).message);
  return whole(response.json());
}

const wordsOf = (error: unknown): string =>
  error instanceof Error && !(error instanceof LostConnection)
    ? error.message
    : "Circles does not answer. Try again in a moment.";

/** Where everything is in one file, to open elsewhere. */
export const EXPORT = "/v1/admin/export";

/** The file of the address book and its copies, as they are when the screen opens. */
export function useFile() {
  const [status, setStatus] = useState<Status>();
  const [problem, setProblem] = useState<string>();
  const [isCopying, setCopying] = useState(false);

  useEffect(() => {
    let isOpen = true;
    ask<Status>("GET", "/v1/admin/status").then(
      (found) => isOpen && setStatus(found),
      (error) => isOpen && setProblem(wordsOf(error)),
    );
    return () => {
      isOpen = false;
    };
  }, []);

  /** Makes a copy now. */
  const backUp = async () => {
    setCopying(true);
    setProblem(undefined);
    try {
      const backups = await ask<Backups>("POST", "/v1/admin/backups");
      setStatus((now) => now && { ...now, backups });
    } catch (error) {
      setProblem(wordsOf(error));
    }
    setCopying(false);
  };
  return { status, problem, isCopying, backUp };
}
