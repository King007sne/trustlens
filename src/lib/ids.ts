import { nanoid } from "nanoid";

/** Unguessable report/upload id (96 bits). Doubles as the R2 object key. */
export const newId = () => nanoid(16);
