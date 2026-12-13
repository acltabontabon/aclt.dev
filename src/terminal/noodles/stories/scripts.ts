import { retell, type Script } from "../director";
import { EVENINGS } from "./evenings";
import { STORIES } from "./index";

/**
 * Everything the director can put on: the evenings written to be watched,
 * and every older conversation retold between a customer and the chef
 * (drawn fresh each time, so a retelling may take another branch). The
 * written-to-be-watched ones come up about twice as often.
 */
export const SCRIPTS: (Script | (() => Script))[] = [
  ...EVENINGS,
  ...STORIES.map((story) => () => {
    const script = retell(story);
    return { ...script, weight: (script.weight ?? 1) * 0.5 };
  }),
];
