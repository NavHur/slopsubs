// Branded ids for tests and their fixtures, without loading the schemas.

import { Brand } from "effect";
import type { FamilyId, PlanId } from "./model";

export const familyId = Brand.nominal<FamilyId>();
export const planId = Brand.nominal<PlanId>();
