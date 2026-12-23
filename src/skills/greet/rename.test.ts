import { expect, it } from "vitest";
import { fillName, markName } from "./rename";

const renamed = (text: string, from: string, to: string) => fillName(markName(text, from), to);

it("carries a corrected name into words that were typed by hand", () => {
  expect(renamed("Dear Anna, happy birthday. Anna's the best, Anna!", "Anna", "Ana")).toBe("Dear Ana, happy birthday. Ana's the best, Ana!");
  expect(renamed("Anna Anna", "Anna", "Ben")).toBe("Ben Ben");
  expect(renamed("Kay José Luis, para kay José Luis.", "José Luis", "Joey")).toBe("Kay Joey, para kay Joey.");
  // a name inside another word isn't the name, and neither is the same word in small letters
  expect(renamed("Annabel said joy to Joy", "Anna", "Ben")).toBe("Annabel said joy to Joy");
  expect(renamed("all the joy in the world, Joy", "Joy", "Ben")).toBe("all the joy in the world, Ben");
  // whatever someone is called, it's only letters
  expect(renamed("Hi A.J. (x)", "A.J.", "$&")).toBe("Hi $& (x)");
});

it("has something to call them while there is no name", () => {
  expect(renamed("Dear Ana", "Ana", "")).toBe("Dear you");
  // nothing typed yet: no word of the letter is taken for a name
  expect(renamed("Dear you, thank you", "", "Ana")).toBe("Dear you, thank you");
});
