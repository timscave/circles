import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// How long `waitFor` and `findBy…` wait: by default 1 s, which a busy machine passes.
configure({ asyncUtilTimeout: 20_000 });

// The checks under scripts/ run in Node, without a page.
if (typeof document !== "undefined") afterEach(cleanup);
