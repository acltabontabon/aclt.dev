import type { Scenario } from "../types";

/**
 * Two stories showing the format. Kept in the corpus: they are real.
 *
 * A node says one or more beats ([who, words, face?]); words can be a list
 * of interchangeable wordings. `ask` offers the visitor two to four answers;
 * a node with neither `ask` nor `next` ends the conversation, and the chef
 * goes back to the broth. The screen always adds a quiet "say nothing".
 */
export const EXAMPLE: Scenario[] = [
  {
    id: "meeting-email",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Long day, huh? What happened?", "You have the look of someone who was in a meeting. What happened?"]]],
        ask: [
          { say: "A meeting that could have been an email.", to: "meeting", tone: "frustrated" },
          { say: "Actually, it was a good day.", to: "good", tone: "content" },
          { say: "Nothing. I just wanted noodles.", to: "noodles", tone: "decline" },
        ],
      },
      meeting: {
        say: [
          ["chef", "Ah. An hour of your life, delivered as a calendar invite.", "flat"],
          ["chef", "We had those here once. Now we just have a menu. Remarkable improvement."],
          ["chef", "Did anything actually get decided?", "brow"],
        ],
        ask: [
          { say: "Not really.", to: "nothing" },
          { say: "We scheduled another meeting.", to: "another", tone: "playful" },
          { say: "I'd rather not talk about it.", to: "drop", tone: "decline" },
        ],
      },
      nothing: {
        say: [
          ["chef", "Then it wasn't a meeting. It was a waiting room with slides.", "shrug"],
          ["chef", "Eat. The noodles have already reached consensus."],
        ],
      },
      another: {
        say: [
          ["chef", "Of course you did.", "stare"],
          ["stage", "The chef stirs the broth for a long moment, as if it might have an opinion."],
          ["chef", "Somewhere, a calendar is quietly eating itself."],
        ],
      },
      drop: { say: [["chef", "Fair. It's had enough of your evening already.", "nod"]] },
      good: {
        say: [
          ["chef", "Good. Say it again so the broth hears.", "smile"],
          ["chef", "Nobody writes a postmortem for a good day. They should. Short one: 'It went fine. We ate.'"],
        ],
      },
      noodles: { say: [["chef", "The most reasonable request I've had all week.", "nod"]] },
    },
  },
  {
    id: "scale-the-kitchen",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Three customers waiting. One pot. One chef. One cat, who is not helping."],
          ["chef", "How should we scale the kitchen?", "think"],
        ],
        ask: [
          { say: "Buy a bigger pot.", to: "pot", tone: "agree" },
          { say: "Introduce Kubernetes.", to: "k8s", tone: "absurd" },
          { say: "Hire another chef.", to: "hire" },
          { say: "Ask the cat.", to: "cat", tone: "playful" },
        ],
      },
      pot: {
        say: [
          ["chef", "Vertical scaling. Unfashionable. Works.", "nod"],
          ["chef", "Most of my career, the answer was a bigger pot. Nobody ever invited me to a conference to say so."],
        ],
      },
      k8s: {
        say: [
          ["chef", "Fine.", "flat"],
          ["stage", "A tiny server rack appears beside the pot. Its little lights blink with great seriousness."],
          ["chef", "There. The noodles are now cloud-native and financially unsustainable."],
          ["chef", "Still three hungry customers. But now they have observability."],
        ],
        do: "rack",
      },
      hire: {
        say: [
          ["chef", "Another chef. Then a lead chef to coordinate the chefs. Then a meeting about the broth.", "sigh"],
          ["chef", "I'll think about it. Which means no."],
        ],
      },
      cat: {
        say: [
          ["stage", "The chef looks at the cat. The cat does not look at the chef."],
          ["cat", "…"],
          ["chef", "He says the queue will resolve itself. Historically, he's not wrong.", "cat"],
        ],
      },
    },
  },
  {
    // a scene: a regular sits down, talks with the chef, and the visitor may chime in.
    // If the visitor doesn't, `idle` carries the scene on by itself; nobody waits.
    id: "senior-migration",
    kind: "scene",
    theme: "architecture",
    guest: "senior",
    start: "in",
    nodes: {
      in: {
        say: [
          ["senior", "We're migrating our migration platform."],
          ["chef", "Extra egg?", "stare"],
          ["senior", "Please."],
        ],
        next: "why",
      },
      why: {
        say: [["senior", "The old one couldn't migrate itself. So now we need a platform to migrate the platform."]],
        ask: [
          { say: "What happens when that one needs migrating?", to: "recursion", tone: "playful" },
          { say: "Is the old one actually broken?", to: "broken" },
          { say: "That sounds exhausting.", to: "tired", tone: "tired" },
        ],
        idle: "quiet",
      },
      recursion: {
        say: [
          ["senior", "Don't. I asked that in the planning meeting. Now I own it."],
          ["chef", "Never ask the question you can be assigned.", "nod"],
        ],
      },
      broken: {
        say: [
          ["senior", "…No. It's just old. And somebody new saw it."],
          ["chef", "Old and working is a rare dish. People keep trying to send it back."],
        ],
      },
      tired: {
        say: [
          ["senior", "It is. Thanks."],
          ["chef", "Eat first. The platform will still be there. That's the problem with platforms.", "smile"],
        ],
      },
      quiet: {
        say: [
          ["stage", "The senior engineer eats in silence. The chef puts a second egg in the bowl without being asked."],
          ["senior", "…Thanks."],
        ],
      },
    },
  },
];
