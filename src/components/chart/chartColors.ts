import { createContext } from "react";
import { familyColor } from "#/lib/families";

/** The colors of the models the page shows; each model's own without them. */
export const ModelColorContext = createContext(familyColor);
