import { z } from "zod";

export const signInPreference = z.enum(["auto", "spaces"]);
export const spaceViewPreference = z.enum(["auto", "board", "backlog", "issues"]);

export type Preferences = {
  signIn: z.infer<typeof signInPreference>;
  spaceView: z.infer<typeof spaceViewPreference>;
};
