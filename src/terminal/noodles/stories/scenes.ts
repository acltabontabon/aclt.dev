import type { Scenario } from "../types";

/**
 * The regulars. One sits at the counter, is served, and talks with the chef;
 * the visitor overhears, and now and then may chime in. When they don't,
 * `idle` lets the two of them finish their own conversation.
 *
 * Chapters (1, 2, 3) are a regular's small story across visits, one a visit.
 */
export const SCENES: Scenario[] = [
  // ——— the Architecture Astronaut ———
  {
    id: "astronaut-broth-layer",
    kind: "scene",
    theme: "architecture",
    guest: "astronaut",
    chapter: 1,
    start: "in",
    nodes: {
      in: {
        say: [
          ["astronaut", "Have you considered separating your noodle preparation from your broth orchestration layer?"],
          ["chef", "Have you considered eating?", "stare"],
        ],
        next: "coupling",
      },
      coupling: {
        say: [
          ["astronaut", ["Right now the noodles know about the broth. That's tight coupling.", "The noodles and the broth share state. In one bowl. Do you see it?"]],
          ["chef", "That's soup.", "flat"],
        ],
        ask: [
          { say: "He's not wrong. The noodles do go soggy.", to: "soggy", tone: "agree" },
          { say: "Put a message queue between pot and bowl.", to: "queue", tone: "absurd" },
          { say: "Can we just eat?", to: "eat", tone: "redirect" },
        ],
        idle: "coffee",
      },
      soggy: {
        say: [
          ["astronaut", "Thank you. Eventual sogginess. It's a consistency problem."],
          ["chef", "It's a you-took-forty-minutes-to-start problem.", "brow"],
        ],
        next: "coffee",
      },
      queue: {
        say: [
          ["chef", "We had one. It was called the counter."],
          ["astronaut", "Was it durable?"],
          ["chef", "It's oak.", "flat"],
        ],
        next: "coffee",
      },
      eat: {
        say: [
          ["chef", "Yes. Everyone eat. Even the orchestration layer.", "nod"],
          ["stage", "The Architecture Astronaut eats, chewing like someone reviewing a pull request."],
        ],
        next: "coffee",
      },
      coffee: {
        say: [
          ["astronaut", "I'm building a coffee machine at home. Event-driven."],
          ["chef", "For one person?", "brow"],
          ["astronaut", "For scale."],
          ["stage", "The chef looks at the cat for a long moment.", "cat"],
        ],
      },
    },
  },
  {
    id: "astronaut-coffee",
    kind: "scene",
    theme: "architecture",
    guest: "astronaut",
    chapter: 2,
    start: "in",
    nodes: {
      in: {
        say: [
          ["astronaut", ["So. The coffee machine.", "I built the coffee machine."]],
          ["chef", "And?", "brow"],
          ["astronaut", "The grinder and the boiler disagreed about whether coffee had happened."],
        ],
        next: "diagram",
      },
      diagram: {
        say: [
          ["stage", "He unrolls an enormous architecture diagram down the counter; it reaches the cat, who moves."],
          ["astronaut", "Grinder service. Boiler service. A saga for the milk."],
          ["chef", "Where's the cup?", "think"],
          ["astronaut", "…The cup is out of scope."],
        ],
        do: "diagram",
        ask: [
          { say: "Did it ever make coffee?", to: "made", tone: "open" },
          { say: "Have you tried a kettle?", to: "kettle", tone: "disagree" },
          { say: "Add a consensus algorithm.", to: "consensus", tone: "absurd" },
          { say: "Can we just eat?", to: "roll", tone: "redirect" },
        ],
        idle: "roll",
      },
      made: {
        say: [
          ["astronaut", "Twice. Once for each version of the truth."],
          ["chef", "Split-brain espresso.", "nod"],
        ],
      },
      kettle: {
        say: [
          ["astronaut", "A kettle doesn't scale."],
          ["chef", "How many people drink the coffee?", "stare"],
          ["astronaut", "…One."],
        ],
      },
      consensus: {
        say: [
          ["astronaut", "I did. The appliances held an election. The toaster won."],
          ["chef", "Nobody ever votes for the toaster. And yet.", "sigh"],
        ],
      },
      roll: {
        say: [
          ["stage", "The Architecture Astronaut rolls the diagram back up, slowly, like a flag at sunset."],
          ["chef", "Eat. Coffee is a morning problem."],
        ],
      },
    },
  },
  {
    id: "astronaut-kettle",
    kind: "scene",
    theme: "philosophy",
    guest: "astronaut",
    chapter: 3,
    start: "in",
    nodes: {
      in: {
        say: [
          ["stage", "The Architecture Astronaut sits down without a laptop, which has never happened."],
          ["astronaut", "I bought a kettle."],
          ["chef", "And?", "brow"],
        ],
        next: "boils",
      },
      boils: {
        say: [
          ["astronaut", "It boils water. That's all it does. I keep waiting for it to need something from me."],
          ["chef", "That's the whole design."],
          ["astronaut", "A single kettle would have done. From the start."],
        ],
        next: "bowl",
      },
      bowl: {
        say: [
          ["stage", "The chef sets down a bowl of his own beside him, and they eat together."],
          ["chef", "It took me fifteen years to find my kettle. You did it in one coffee machine.", "smile"],
          ["astronaut", "I'm giving a talk next month. On the coffee mesh."],
          ["chef", "Give it. End on the kettle.", "nod"],
        ],
        do: "chefBowl",
      },
    },
  },
  {
    id: "astronaut-spoon",
    kind: "scene",
    theme: "absurd",
    guest: "astronaut",
    weight: 0.4,
    start: "in",
    nodes: {
      in: {
        say: [
          ["astronaut", "Settle something for me. Which spoon is more scalable?"],
          ["stage", "The chef holds up the ladle without a word."],
          ["chef", "One ladle. Forty bowls.", "stare"],
          ["astronaut", "Vertical scaling. A spoon per noodle scales horizontally."],
        ],
        next: "debate",
      },
      debate: {
        say: [
          ["chef", "And who coordinates the spoons?", "brow"],
          ["astronaut", "A spoon control plane."],
          ["chef", "That's a ladle with extra steps.", "flat"],
        ],
        ask: [
          { say: "The ladle. Obviously.", to: "ladle", tone: "agree" },
          { say: "A spoon service mesh.", to: "mesh", tone: "absurd" },
          { say: "Chopsticks. Stateless.", to: "chopsticks", tone: "playful" },
          { say: "Can we just eat?", to: "eat", tone: "redirect" },
        ],
        idle: "settle",
      },
      ladle: {
        say: [
          ["astronaut", "Single point of failure."],
          ["chef", "Eleven years, it has never failed me. I have failed it. Twice.", "think"],
        ],
      },
      mesh: {
        say: [
          ["astronaut", "Thank you."],
          ["stage", "The chef hands the Architecture Astronaut exactly one spoon, which he holds like a cluster of one.", "stare"],
        ],
      },
      chopsticks: {
        say: [
          ["astronaut", "…Stateless. Deployed in pairs. Horizontally scaled by default."],
          ["chef", "Don't.", "flat"],
          ["astronaut", "I'm going to need a minute."],
        ],
      },
      eat: {
        say: [
          ["chef", "Yes. Pick a spoon. Any spoon."],
          ["stage", "The Architecture Astronaut picks one, then quietly checks which one the chef uses."],
        ],
      },
      settle: {
        say: [
          ["chef", "What matters is latency. How far is the spoon from your mouth?", "think"],
          ["astronaut", "About eight centimetres."],
          ["chef", "Then it's fast enough."],
          ["astronaut", "…It's fast enough."],
        ],
      },
    },
  },
  {
    id: "astronaut-ladle",
    kind: "scene",
    theme: "kitchen",
    guest: "astronaut",
    start: "in",
    nodes: {
      in: {
        say: [
          ["astronaut", "Can I say something about your ladle?"],
          ["chef", "No.", "flat"],
          ["astronaut", "It's a single point of failure."],
        ],
        recall: {
          if: "kubernetes",
          say: [
            ["astronaut", "Someone put a cluster in your kitchen. Finally."],
            ["chef", "It wasn't my idea.", "flat"],
            ["astronaut", "Still. Your ladle is a single point of failure."],
          ],
        },
        next: "point",
      },
      point: {
        say: [
          ["stage", "The chef looks at the ladle. It is the only ladle."],
          ["chef", "…It snapped last winter. I served soup with a mug for two days.", "think"],
          ["astronaut", "Redundancy."],
        ],
        next: "spare",
      },
      spare: {
        say: [
          ["stage", "The chef takes a second ladle from a drawer and hangs it beside the first."],
          ["chef", "Don't make this a pattern.", "sigh"],
          ["astronaut", "I'll draw it up."],
          ["chef", "You won't."],
        ],
      },
    },
  },

  // ——— the junior developer ———
  {
    id: "junior-language",
    kind: "scene",
    theme: "career",
    guest: "junior",
    chapter: 1,
    start: "in",
    nodes: {
      in: {
        say: [
          ["junior", ["Should I learn another programming language?", "Okay, big question. Should I learn another programming language?"]],
          ["chef", "Can you finish the thing you're building with the first one?", "stare"],
        ],
        next: "thing",
      },
      thing: {
        say: [
          ["junior", "It's eighty percent done!"],
          ["chef", "Which eighty?", "brow"],
          ["junior", "…The login page. And dark mode."],
        ],
        recall: {
          if: "side-projects",
          say: [
            ["junior", "It's eighty percent done!"],
            ["chef", "Someone else at this counter has a few of those.", "brow"],
            ["junior", "…It's the login page. And dark mode."],
          ],
        },
        ask: [
          { say: "Learn it. Curiosity is never wasted.", to: "curious", tone: "ambitious" },
          { say: "Finish the first one.", to: "finish", tone: "agree" },
          { say: "Learn three. Fail at all of them.", to: "three", tone: "absurd" },
          { say: "Let him eat.", to: "eat", tone: "redirect" },
        ],
        idle: "todo",
      },
      curious: {
        say: [
          ["chef", "Fair. I learned four on the way here.", "nod"],
          ["junior", "See?"],
          ["chef", "Now I mostly speak broth. Make of that what you will."],
        ],
      },
      finish: {
        say: [
          ["junior", "But the new one has really good error messages."],
          ["chef", "Yours will have error messages too. Once it does something.", "shrug"],
        ],
      },
      three: {
        say: [
          ["junior", "Wait, really?"],
          ["chef", "No.", "flat"],
          ["stage", "The junior developer writes it down anyway."],
        ],
      },
      eat: {
        say: [
          ["stage", "The junior developer opens his laptop, looks at the bowl, and closes it again."],
          ["chef", "Good.", "nod"],
        ],
      },
      todo: {
        say: [
          ["chef", "What does it do?"],
          ["junior", "It's a to-do app."],
          ["chef", "Does it do the to-dos?", "brow"],
          ["junior", "It has dark mode."],
        ],
      },
    },
  },
  {
    id: "junior-almost-rewrote",
    kind: "scene",
    theme: "side",
    guest: "junior",
    chapter: 2,
    start: "in",
    nodes: {
      in: {
        say: [
          ["junior", "I almost rewrote my app in a new framework last week."],
          ["chef", "Almost?", "brow"],
          ["junior", "I asked myself whether the old one was working. It was. So I didn't."],
        ],
        recall: {
          if: "rewrite",
          say: [
            ["junior", "I almost rewrote my app in a new framework last week."],
            ["chef", "Somebody at this counter should hear the rest of this.", "brow"],
            ["junior", "I asked myself whether the old one was working. It was. So I didn't."],
          ],
        },
        next: "users",
      },
      users: {
        say: [
          ["junior", "I fixed the login instead. It does to-dos now. Three users."],
          ["chef", "Who?"],
          ["junior", "Me, my mum, and a bot that signs up every Tuesday."],
          ["chef", "Two humans. My last platform had fewer, and a budget.", "smile"],
        ],
      },
    },
  },
  {
    id: "junior-finished",
    kind: "scene",
    theme: "career",
    guest: "junior",
    chapter: 3,
    start: "in",
    nodes: {
      in: {
        say: [
          ["stage", "The junior developer sits down slowly and orders without looking at the menu."],
          ["junior", "It's done. It's live. A stranger filed a bug report."],
          ["chef", "A stranger.", "nod"],
          ["junior", "'Love this app. The delete button deletes the wrong thing.'"],
        ],
        next: "bug",
      },
      bug: {
        say: [["chef", "Then it's real. Nobody files bugs against things that don't matter."]],
        ask: [
          { say: "Congratulations. Really.", to: "congrats", tone: "content" },
          { say: "So which language next?", to: "next", tone: "playful" },
          { say: "Now rewrite it in Rust.", to: "rust", tone: "absurd" },
        ],
        idle: "egg",
      },
      congrats: {
        say: [
          ["junior", "Thanks. It felt smaller than I thought it would. In a good way."],
          ["chef", "Finished things usually do.", "nod"],
        ],
      },
      next: {
        say: [
          ["junior", "After I fix the delete button."],
          ["stage", "The chef nods slowly, as if a password has been spoken correctly."],
        ],
      },
      rust: {
        say: [
          ["junior", "No."],
          ["chef", "He said no. Somebody write that down.", "smile"],
        ],
      },
      egg: {
        say: [
          ["stage", "The chef drops an extra egg into the junior developer's bowl."],
          ["chef", "Finishing gets an egg. House rule. It hasn't come up in a while."],
        ],
      },
    },
  },
  {
    id: "junior-java-to-go",
    kind: "scene",
    theme: "architecture",
    guest: "junior",
    start: "in",
    nodes: {
      in: {
        say: [
          ["junior", "We're thinking of moving our entire Java platform to Go."],
          ["chef", "Is the current platform working?"],
          ["junior", "Yes."],
          ["chef", "Interesting.", "stare"],
        ],
        ask: [
          { say: "Have you benchmarked the actual bottleneck?", to: "bench", tone: "open" },
          { say: "Rust would be funnier.", to: "rust", tone: "playful" },
          { say: "A migration is obviously the only solution.", to: "migrate", tone: "playful", sets: "rewrite" },
          { say: "Can we just eat?", to: "eat", tone: "redirect" },
        ],
        idle: "talk",
      },
      bench: {
        say: [
          ["junior", "…The bottleneck is one database query from 2014."],
          ["chef", "So the plan is to move everything except the problem.", "nod"],
        ],
      },
      rust: {
        say: [
          ["junior", "Oh. Oh, actually—"],
          ["chef", "No.", "flat"],
          ["stage", "The chef slides a bowl over the junior developer's notebook."],
        ],
      },
      migrate: {
        say: [
          ["chef", "Every migration starts with 'obviously'.", "flat"],
          ["chef", "Then a year of 'nearly'. Then a party for the last service, which never comes."],
          ["junior", "Hang on, I need to write that down."],
        ],
      },
      eat: {
        say: [
          ["chef", "Yes. Both of you.", "nod"],
          ["junior", "…This is very good broth."],
          ["chef", "It's been running on the same stack for six years."],
        ],
      },
      talk: {
        say: [
          ["junior", "Someone on the team saw a talk."],
          ["chef", "Ah. The talk.", "sigh"],
          ["chef", "Eat. The talk will still be on the internet tomorrow."],
        ],
      },
    },
  },

  // ——— the product manager ———
  {
    id: "pm-two-minutes",
    kind: "scene",
    theme: "meetings",
    guest: "pm",
    chapter: 1,
    start: "in",
    nodes: {
      in: {
        say: [
          ["pm", ["Can I get the noodles in two minutes instead of three?", "Quick one: can we bring the noodles in to two minutes? Instead of three?"]],
          ["chef", "You can have uncooked noodles immediately.", "flat"],
        ],
        next: "scope",
      },
      scope: {
        say: [
          ["pm", "What if we cut scope? No egg."],
          ["chef", "Still three minutes. The egg was never on the critical path."],
        ],
        ask: [
          { say: "What's actually taking three minutes?", to: "why", tone: "open" },
          { say: "Ship them raw. Iterate in the bowl.", to: "raw", tone: "absurd" },
          { say: "Three minutes is fine.", to: "fine", tone: "agree" },
        ],
        idle: "timer",
      },
      why: {
        say: [
          ["chef", "Water. It boils when it boils. I've asked it nicely."],
          ["pm", "Could we add more water?"],
          ["chef", "That makes it slower.", "stare"],
          ["pm", "…Oh."],
        ],
      },
      raw: {
        say: [
          ["pm", "That's actually not—"],
          ["chef", "It is not.", "stare"],
        ],
      },
      fine: {
        say: [
          ["pm", "Is it? Nobody has ever said that to me."],
          ["chef", "Sit with it. You have three minutes.", "smile"],
        ],
      },
      timer: {
        say: [
          ["stage", "The product manager starts a timer on his phone and watches it the entire time."],
          ["chef", "Three minutes."],
          ["pm", "On time. Huh."],
          ["chef", "It was always going to be.", "shrug"],
        ],
      },
    },
  },
  {
    id: "pm-good-enough",
    kind: "scene",
    theme: "leadership",
    guest: "pm",
    chapter: 2,
    start: "in",
    nodes: {
      in: {
        say: [
          ["pm", "When will the broth be ready? I need a date."],
          ["chef", "It's been ready since four. It'll be better at midnight."],
          ["pm", "So which one do I put down?"],
        ],
        next: "trade",
      },
      trade: {
        say: [
          ["chef", "Depends what you need it for.", "shrug"],
          ["pm", "…Is there a version that's good enough by eight, and it gets better after?"],
          ["stage", "The chef stops stirring."],
          ["chef", "That's a good question. I'm annoyed it's a good question.", "think"],
        ],
        next: "rubs",
      },
      rubs: {
        say: [
          ["pm", "I've sat in a lot of engineering meetings. Some of it rubs off."],
          ["chef", "Eight, then. Good enough at eight.", "nod"],
        ],
      },
    },
  },
  {
    id: "pm-reasonable-deadline",
    kind: "scene",
    theme: "leadership",
    guest: "pm",
    chapter: 3,
    start: "in",
    nodes: {
      in: {
        say: [
          ["pm", "I asked the team how long it would take. They said two weeks. I said okay."],
          ["chef", "Just okay?", "brow"],
          ["pm", "Just okay. It shipped in two weeks. Nobody cried."],
        ],
        next: "discovery",
      },
      discovery: {
        say: [
          ["pm", "I think I've discovered something."],
          ["chef", "A reasonable deadline."],
          ["pm", "Is that a known thing?"],
          ["chef", "Known. Rarely seen in the wild.", "nod"],
        ],
        ask: [
          { say: "That's a big deal, honestly.", to: "big", tone: "content" },
          { say: "Could it have been ten days, though?", to: "ten", tone: "playful" },
          { say: "Let him enjoy it.", to: "enjoy", tone: "redirect" },
        ],
        idle: "three",
      },
      big: {
        say: [
          ["pm", "It felt like one. Is that strange?"],
          ["chef", "No. It's the first deadline you've set that was about the work.", "nod"],
        ],
      },
      ten: {
        say: [
          ["pm", "…No. Stop it."],
          ["chef", "He's cured.", "cat"],
        ],
      },
      enjoy: {
        say: [
          ["chef", "Yes. Let's all just have this one."],
          ["stage", "The product manager eats, and does not once look at his phone."],
        ],
      },
      three: {
        say: [
          ["pm", "And three minutes for the noodles is fine. By the way."],
          ["chef", "I know. Thank you anyway.", "smile"],
        ],
      },
    },
  },
  {
    id: "pm-sync",
    kind: "scene",
    theme: "meetings",
    guest: "pm",
    start: "in",
    nodes: {
      in: {
        say: [
          ["pm", ["Can we do a quick sync on the broth? Fifteen minutes.", "Could I grab you for a quick sync? Broth status, fifteen minutes max."]],
          ["chef", "The broth doesn't sync. It simmers.", "flat"],
          ["pm", "Okay, async then. Can you give me a status?"],
          ["chef", "Soup."],
        ],
        next: "sign",
      },
      sign: {
        say: [
          ["stage", "The chef hangs a sign on the post: MEETINGS PERMANENTLY DISCONTINUED."],
          ["pm", "…Is that new?"],
          ["chef", "It's older than the shop. I brought it with me."],
        ],
        recall: {
          if: "meeting",
          say: [
            ["stage", "The chef hangs a sign on the post: MEETINGS PERMANENTLY DISCONTINUED."],
            ["pm", "…Is that new?"],
            ["chef", "Someone at this counter already sat through one today. That's the limit.", "flat"],
          ],
        },
        do: "sign",
      },
    },
  },
  {
    id: "pm-half-portion",
    kind: "scene",
    theme: "kitchen",
    guest: "pm",
    start: "in",
    nodes: {
      in: {
        say: [
          ["pm", "People keep leaving half the bowl. Have you thought about a smaller portion?"],
          ["stage", "The chef stares at him for slightly too long."],
          ["chef", "…That's reasonable.", "think"],
          ["pm", "Sorry, can you say that again?"],
        ],
        next: "again",
      },
      again: {
        say: [["chef", "It's reasonable. The cat loses his leftovers, but it's reasonable."]],
        ask: [
          { say: "Did customers actually ask for it?", to: "asked", tone: "open" },
          { say: "Make it a subscription.", to: "sub", tone: "absurd" },
          { say: "The cat would object.", to: "cat", tone: "playful" },
        ],
        idle: "rooms",
      },
      asked: {
        say: [
          ["pm", "Four of them. I wrote it down."],
          ["stage", "He shows the chef a napkin with four neat tally marks on it."],
          ["chef", "That's more research than most roadmaps I've seen.", "nod"],
        ],
      },
      sub: {
        say: [
          ["pm", "No. Honestly, no."],
          ["chef", "Look at that. He's grown.", "smile"],
        ],
      },
      cat: {
        say: [
          ["cat", "mrow"],
          ["chef", "The cat objects. Noted. Overruled.", "cat"],
        ],
      },
      rooms: {
        say: [
          ["pm", "Nobody's called one of my ideas reasonable in about a year."],
          ["chef", "Maybe they were in the wrong rooms. This one's fine.", "shrug"],
        ],
      },
    },
  },

  // ——— the AI maximalist ———
  {
    id: "maximalist-ai-first",
    kind: "scene",
    theme: "ai",
    guest: "maximalist",
    start: "in",
    nodes: {
      in: {
        say: [
          ["maximalist", ["Your noodle shop needs an AI-first strategy.", "Honestly? This place needs an AI-first strategy."]],
          ["chef", "Our strategy is broth-first.", "flat"],
          ["maximalist", "Imagine an AI that predicts what everyone will order."],
          ["chef", "Noodles."],
        ],
        ask: [
          { say: "What would the AI actually do here?", to: "what", tone: "open" },
          { say: "Fine-tune it on the broth.", to: "tune", tone: "absurd" },
          { say: "Can we just eat?", to: "eat", tone: "redirect" },
        ],
        idle: "predict",
      },
      what: {
        say: [
          ["maximalist", "Personalise the bowl. Optimise the broth. Summarise the soup."],
          ["chef", "Summary: it's soup.", "flat"],
        ],
      },
      tune: {
        say: [
          ["maximalist", "Yes! Do you have the recipe in a structured format?"],
          ["chef", "It's in my head. Unstructured. Mostly instinct and regret.", "think"],
        ],
      },
      eat: {
        say: [
          ["chef", "We can. Even he can.", "nod"],
          ["stage", "The AI maximalist eats one noodle and, for a moment, forgets his strategy."],
        ],
      },
      predict: {
        say: [
          ["maximalist", "It would learn from every order."],
          ["chef", "I already do that. You take extra spring onion and pretend you don't."],
          ["maximalist", "…Huh. You're basically a model."],
          ["chef", "I'm a man with a pot.", "shrug"],
        ],
      },
    },
  },
  {
    id: "maximalist-agent",
    kind: "scene",
    theme: "ai",
    guest: "maximalist",
    start: "in",
    nodes: {
      in: {
        say: [
          ["maximalist", "I built a noodle agent. Fully autonomous."],
          ["stage", "He sets a small, earnest robot on the counter, and its little eyes blink on."],
          ["chef", "What does it do?", "brow"],
        ],
        do: "robot",
        next: "orders",
      },
      orders: {
        say: [
          ["maximalist", "It orders for me. Last night it ordered forty bowls."],
          ["chef", "Who paid?"],
          ["maximalist", "The agent."],
          ["chef", "With what?", "stare"],
        ],
        next: "card",
      },
      card: {
        say: [
          ["maximalist", "…My card."],
          ["stage", "The robot reaches out to pet the cat, who gets up and walks away."],
          ["chef", "Autonomy has limits.", "cat"],
          ["maximalist", "It's in beta."],
        ],
        do: "catLeaves",
      },
    },
  },
  {
    id: "maximalist-replaced",
    kind: "scene",
    theme: "ai",
    guest: "maximalist",
    start: "in",
    nodes: {
      in: {
        say: [
          ["maximalist", "Don't you worry AI will replace you?"],
          ["chef", "I've been replaced before. By a reorg. So I came here.", "shrug"],
          ["maximalist", "Do you miss it?"],
        ],
        next: "miss",
      },
      miss: {
        say: [
          ["chef", "Some of the people. None of the slides."],
          ["maximalist", "An AI could at least do your inventory."],
          ["chef", "…It could. Right now the cat does inventory. He mostly counts fish.", "think"],
        ],
        ask: [
          { say: "He's right about the inventory.", to: "inventory", tone: "agree" },
          { say: "Can an AI taste broth?", to: "taste", tone: "open" },
          { say: "Let the man cook.", to: "cook", tone: "redirect" },
        ],
        idle: "fish",
      },
      inventory: {
        say: [
          ["chef", "He is. Don't tell him.", "nod"],
          ["maximalist", "I'm right here."],
          ["chef", "I know."],
        ],
      },
      taste: {
        say: [
          ["maximalist", "Not yet."],
          ["chef", "Then we have a few good years.", "smile"],
          ["maximalist", "Maybe four."],
          ["chef", "I'll take four."],
        ],
      },
      cook: {
        say: [
          ["chef", "Thank you."],
          ["stage", "The chef turns back to the pot, and the AI maximalist watches him the way people watch a fire."],
        ],
      },
      fish: {
        say: [
          ["stage", "The cat opens one eye, as if it heard its job being discussed."],
          ["chef", "He's not worried either.", "cat"],
        ],
      },
    },
  },

  // ——— the consultant ———
  {
    id: "consultant-ecosystem",
    kind: "scene",
    theme: "leadership",
    guest: "consultant",
    chapter: 1,
    start: "in",
    nodes: {
      in: {
        say: [
          ["consultant", "We should establish a synergistic noodle delivery ecosystem."],
          ["stage", "The chef sets a bowl in front of him."],
          ["chef", "Here is a bowl."],
          ["consultant", "Right, but holistically—"],
        ],
        next: "journey",
      },
      journey: {
        say: [
          ["chef", "It's holistically a bowl.", "flat"],
          ["consultant", "I'm only saying there's untapped value in the end-to-end slurp journey."],
        ],
        ask: [
          { say: "What does that mean, exactly?", to: "mean", tone: "open" },
          { say: "Leverage the broth.", to: "leverage", tone: "absurd" },
          { say: "It's a bowl.", to: "bowl", tone: "agree" },
        ],
        idle: "taste",
      },
      mean: {
        say: [
          ["consultant", "…It means people should enjoy the soup."],
          ["chef", "They do."],
          ["consultant", "Then we're aligned."],
          ["chef", "We were aligned before you got here.", "stare"],
        ],
      },
      leverage: {
        say: [
          ["consultant", "Yes. Exactly. You get it."],
          ["chef", "Don't encourage him. He bills by the hour.", "flat"],
        ],
      },
      bowl: {
        say: [
          ["consultant", "…It is a bowl."],
          ["stage", "The consultant looks at the bowl as if seeing one for the first time."],
        ],
      },
      taste: {
        say: [
          ["stage", "The consultant tastes the broth and stops talking, which nobody here has seen before."],
          ["consultant", "Hm."],
          ["chef", "Mm.", "nod"],
        ],
      },
    },
  },
  {
    id: "consultant-fine-all-along",
    kind: "scene",
    theme: "philosophy",
    guest: "consultant",
    chapter: 2,
    start: "in",
    nodes: {
      in: {
        say: [
          ["consultant", "I finished my review of the soup. Forty-two slides."],
          ["chef", "And?", "brow"],
          ["stage", "The consultant looks into his bowl for a long time."],
        ],
        next: "admit",
      },
      admit: {
        say: [
          ["consultant", "It was fine. It was always fine."],
          ["consultant", "I recommended changing the garnish so the engagement had a deliverable."],
          ["chef", "That's the most honest slide you've ever made.", "nod"],
        ],
        next: "partners",
      },
      partners: {
        say: [
          ["consultant", "Don't tell the partners."],
          ["chef", "I don't know any partners. I know a cat.", "cat"],
          ["stage", "The consultant leaves a generous tip, and puts the garnish back exactly where it was."],
        ],
      },
    },
  },
  {
    id: "consultant-two-by-two",
    kind: "scene",
    theme: "meetings",
    guest: "consultant",
    start: "in",
    nodes: {
      in: {
        say: [
          ["consultant", "I've mapped your menu on a two-by-two. High slurp, low broth. Low slurp, high—"],
          ["chef", "Hungry. Not hungry.", "flat"],
          ["consultant", "…That's a one-by-two."],
          ["chef", "It's been working."],
        ],
        next: "napkin",
      },
      napkin: {
        say: [["stage", "The consultant quietly redraws it on a napkin as a one-by-two, and looks a little relieved."]],
      },
    },
  },
  {
    id: "consultant-stakeholders",
    kind: "scene",
    theme: "leadership",
    guest: "consultant",
    start: "in",
    nodes: {
      in: {
        say: [
          ["consultant", "Before we change anything, we need to align the stakeholders."],
          ["chef", "We're not changing anything."],
          ["consultant", "Still. Who are the stakeholders here?"],
        ],
        ask: [
          { say: "The cat.", to: "cat", tone: "playful" },
          { say: "Whoever's hungry.", to: "hungry", tone: "open" },
          { say: "Can we just eat?", to: "eat", tone: "redirect" },
        ],
        idle: "pot",
      },
      cat: {
        say: [
          ["stage", "Everyone looks at the cat, asleep on the stool by the door."],
          ["chef", "Aligned.", "cat"],
          ["consultant", "…Is he?"],
          ["chef", "He has never once disagreed with anything."],
        ],
      },
      hungry: {
        say: [
          ["consultant", "That's… a remarkably clean model."],
          ["chef", "Hungry people and a chef. Two stakeholders. One meeting, and it's called dinner.", "shrug"],
        ],
      },
      eat: {
        say: [
          ["consultant", "Fine. Let's take it offline."],
          ["chef", "That's where everything good happens.", "nod"],
        ],
      },
      pot: {
        say: [
          ["chef", "Me. The cat. The pot. The pot has the most influence.", "think"],
          ["consultant", "Can I quote you on that?"],
          ["chef", "No."],
        ],
      },
    },
  },

  // ——— the mysterious regular ———
  {
    id: "mystic-waiting",
    kind: "scene",
    theme: "philosophy",
    guest: "mystic",
    chapter: 1,
    start: "in",
    nodes: {
      in: {
        say: [
          ["mystic", "Have you ever wondered whether the noodles are waiting for us?"],
          ["stage", "The chef turns to the empty end of the counter."],
          ["chef", "He's been here since Thursday.", "flat"],
        ],
        next: "waiting",
      },
      waiting: {
        say: [["mystic", "Every noodle is waiting. Some for the bowl. Some for nothing at all."]],
        ask: [
          { say: "Waiting for what?", to: "what", tone: "open" },
          { say: "Which Thursday?", to: "thursday", tone: "playful" },
          { say: "I'll eat mine before it decides.", to: "eat", tone: "redirect" },
        ],
        idle: "steam",
      },
      what: {
        say: [
          ["mystic", "For us to stop waiting."],
          ["chef", "Then they'll go cold."],
          ["mystic", "Yes."],
          ["chef", "That's not a lesson. That's soup.", "flat"],
        ],
      },
      thursday: {
        say: [
          ["mystic", "The first one."],
          ["chef", "I've stopped asking.", "stare"],
        ],
      },
      eat: {
        say: [
          ["mystic", "Wise."],
          ["chef", "Practical.", "shrug"],
        ],
      },
      steam: {
        say: [
          ["stage", "The mysterious regular watches the steam rise, nodding along to something nobody else can hear."],
          ["chef", "He does this. I charge him for one bowl a day. It seems fair to both of us."],
        ],
      },
    },
  },
  {
    id: "mystic-leaving",
    kind: "scene",
    theme: "philosophy",
    guest: "mystic",
    chapter: 2,
    start: "in",
    nodes: {
      in: {
        say: [
          ["mystic", "I'm leaving tonight."],
          ["chef", "Leaving for where?", "brow"],
          ["mystic", "Thursday."],
          ["stage", "The chef stares at him, then stirs the broth.", "stare"],
        ],
        next: "coin",
      },
      coin: {
        say: [
          ["stage", "He pays with a coin the chef has never seen, from a country that may not exist."],
          ["chef", "This isn't money."],
          ["mystic", "Not yet."],
        ],
        next: "see",
      },
      see: {
        say: [
          ["mystic", "See you Thursday."],
          ["chef", "Which—"],
          ["mystic", "You'll know."],
          ["chef", "I won't.", "sigh"],
        ],
      },
    },
  },
  {
    id: "mystic-rain",
    kind: "scene",
    theme: "philosophy",
    guest: "mystic",
    sky: ["rain", "storm"],
    start: "in",
    nodes: {
      in: {
        say: [
          ["mystic", "The rain doesn't fall. The sky is letting go."],
          ["chef", "The gutter takes it personally."],
          ["mystic", "Everything ends in a gutter."],
          ["chef", "Not the soup. The soup ends in you.", "think"],
        ],
        next: "settled",
      },
      settled: {
        say: [["stage", "The mysterious regular considers this for a long time, then nods, as if a debt has been settled."]],
      },
    },
  },
  {
    id: "mystic-steam",
    kind: "scene",
    theme: "philosophy",
    guest: "mystic",
    start: "in",
    nodes: {
      in: {
        say: [
          ["mystic", "Where does the steam go?"],
          ["chef", "Up."],
          ["mystic", "And then?"],
          ["chef", "…I don't know. I've never followed it.", "think"],
        ],
        ask: [
          { say: "The ceiling, mostly.", to: "ceiling", tone: "playful" },
          { say: "Somewhere better, maybe.", to: "better", tone: "open" },
          { say: "Let's not follow it.", to: "not", tone: "redirect" },
        ],
        idle: "watch",
      },
      ceiling: {
        say: [
          ["mystic", "That's what it wants you to think."],
          ["chef", "The ceiling? Or the steam?", "brow"],
          ["mystic", "Yes."],
        ],
      },
      better: {
        say: [
          ["mystic", "Or nowhere. Nowhere is also fine."],
          ["chef", "I think I agree with that. I don't love that I agree with that.", "think"],
        ],
      },
      not: {
        say: [["chef", "Agreed. Some things you just let go up.", "nod"]],
      },
      watch: {
        say: [
          ["stage", "The mysterious regular and the chef watch the steam together, and neither says anything for a while."],
          ["chef", "It comes back down as rain, probably. Same water. Different night."],
        ],
      },
    },
  },

  // ——— the senior engineer ———
  {
    id: "senior-reorg",
    kind: "scene",
    theme: "leadership",
    guest: "senior",
    chapter: 1,
    start: "in",
    nodes: {
      in: {
        say: [
          ["senior", "We got reorganised."],
          ["chef", "Again?", "brow"],
          ["senior", "Same team. Same problems. New name, new manager, new slide."],
          ["chef", "What's the new name?"],
        ],
        next: "name",
      },
      name: {
        say: [
          ["senior", "Platform Enablement Experience."],
          ["chef", "…Extra egg.", "flat"],
          ["senior", "Three reorgs in two years. I've had more team names than deploys."],
        ],
        ask: [
          { say: "That sounds exhausting.", to: "tired", tone: "tired" },
          { say: "What did the old name mean?", to: "old", tone: "playful" },
          { say: "Does anything actually change?", to: "change", tone: "open" },
        ],
        idle: "quiet",
      },
      tired: {
        say: [
          ["senior", "It is."],
          ["chef", "Reorgs land hardest on whoever keeps things running through them.", "nod"],
          ["senior", "…Yeah. Thanks."],
        ],
      },
      old: {
        say: [
          ["senior", "Nobody knows. That's why they changed it."],
          ["chef", "And the new one?"],
          ["senior", "Nobody knows yet. That's progress."],
        ],
      },
      change: {
        say: [
          ["senior", "The org chart. My email signature."],
          ["chef", "This broth hasn't changed in six years."],
          ["senior", "Don't reorg it."],
          ["chef", "Never.", "smile"],
        ],
      },
      quiet: {
        say: [
          ["stage", "The senior engineer eats slowly. The chef leaves him to it."],
          ["senior", "This is the only thing in my week that kept its name."],
        ],
      },
    },
  },
  {
    id: "senior-nothing-on-fire",
    kind: "scene",
    theme: "life",
    guest: "senior",
    chapter: 2,
    start: "in",
    nodes: {
      in: {
        say: [
          ["senior", "Nothing's on fire."],
          ["chef", "Then why are you here?", "brow"],
          ["senior", "That's why."],
        ],
        next: "sit",
      },
      sit: {
        say: [
          ["stage", "The chef sets down a bowl of his own beside him, and the two of them watch the street."],
          ["chef", "It's a good night for nothing.", "nod"],
        ],
        do: "chefBowl",
        next: "next",
      },
      next: {
        say: [
          ["senior", "Same time next week?"],
          ["chef", "I don't do reservations."],
          ["senior", "Good."],
        ],
      },
    },
  },
  {
    id: "senior-flapping-alert",
    kind: "scene",
    theme: "incidents",
    guest: "senior",
    start: "in",
    nodes: {
      in: {
        say: [
          ["stage", "The senior engineer's phone buzzes. He reads it without moving his head."],
          ["senior", "Flapping alert. It'll resolve itself."],
          ["chef", "How often does it do that?"],
          ["senior", "Every night since 2021. Nobody owns it."],
        ],
        next: "own",
      },
      own: {
        say: [
          ["chef", "Why not delete it?", "brow"],
          ["senior", "Because the night I delete it is the night it's right."],
        ],
        ask: [
          { say: "Has it ever been right?", to: "right", tone: "open" },
          { say: "Turn it off. Live dangerously.", to: "off", tone: "playful" },
          { say: "Can we just eat?", to: "eat", tone: "redirect" },
        ],
        idle: "down",
      },
      right: {
        say: [
          ["senior", "Once. In 2022. Coincidence."],
          ["chef", "Then it's a superstition with a pager.", "flat"],
        ],
      },
      off: {
        say: [
          ["senior", "…You first."],
          ["chef", "I turned mine off for good. Now I have soup.", "smile"],
        ],
      },
      eat: {
        say: [
          ["senior", "Yes. Please."],
          ["stage", "He turns the phone face down and picks up his spoon."],
        ],
      },
      down: {
        say: [
          ["stage", "He turns the phone face down and picks up his spoon."],
          ["chef", "It'll still be flapping after the soup. That's the one comfort.", "shrug"],
        ],
      },
    },
  },

  // ——— the quiet regular ———
  {
    id: "quiet-usual",
    kind: "scene",
    theme: "life",
    guest: "quiet",
    chapter: 1,
    start: "in",
    nodes: {
      in: {
        say: [
          ["stage", "The quiet regular sits in the same seat as always and hangs his coat on the same hook."],
          ["stage", "The chef starts his usual without asking: light broth, extra spring onion."],
        ],
        next: "rain",
      },
      rain: {
        say: [
          ["stage", "He eats slowly and watches the street."],
          ["cat", "prrt"],
          ["stage", "The cat climbs into his lap. He lets it."],
        ],
        next: "pay",
      },
      pay: {
        say: [
          ["stage", "He leaves exact change, stacked neatly, and nods once."],
          ["chef", "Tomorrow.", "nod"],
        ],
      },
    },
  },
  {
    id: "quiet-umbrella",
    kind: "scene",
    theme: "life",
    guest: "quiet",
    chapter: 2,
    start: "in",
    nodes: {
      in: {
        say: [
          ["stage", "The quiet regular comes in and points at the same thing as always."],
          ["chef", "Usual.", "nod"],
        ],
        next: "watch",
      },
      watch: {
        say: [
          ["stage", "He finishes, then sits a while longer, watching the street."],
          ["chef", "No hurry."],
        ],
        next: "leave",
      },
      leave: {
        say: [
          ["stage", "On his way out he hangs a spare umbrella on the hook by the door, for whoever gets caught out next."],
          ["chef", "He does that. Someone always needs one."],
        ],
      },
    },
  },
  {
    id: "quiet-one-line",
    kind: "scene",
    theme: "philosophy",
    guest: "quiet",
    chapter: 3,
    start: "in",
    nodes: {
      in: {
        say: [
          ["stage", "The quiet regular eats his usual, watches the street, and scratches the cat behind the ears."],
          ["chef", "Same as always.", "nod"],
        ],
        next: "stand",
      },
      stand: {
        say: [
          ["stage", "He stands, pays, and stops at the curtain."],
          ["quiet", "I used to think quiet meant nothing was happening."],
        ],
        next: "after",
      },
      after: {
        say: [["stage", "The chef stops stirring, and doesn't start again for a while.", "stare"]],
      },
    },
  },
  {
    id: "quiet-cat",
    kind: "scene",
    theme: "life",
    guest: "quiet",
    start: "in",
    nodes: {
      in: {
        say: [["stage", "The quiet regular sits down. The chef slides his usual across without a word."]],
        next: "cat",
      },
      cat: {
        say: [
          ["stage", "The cat gets up from its cushion and pads over to sit beside him."],
          ["chef", "Traitor.", "cat"],
        ],
        do: "catLeaves",
        next: "go",
      },
      go: {
        say: [
          ["stage", "He finishes, leaves exact change, and touches the cat's head once on the way out."],
          ["chef", "Every time.", "sigh"],
        ],
      },
    },
  },
  {
    id: "quiet-lantern",
    kind: "scene",
    theme: "kitchen",
    guest: "quiet",
    start: "in",
    nodes: {
      in: {
        say: [["stage", "The quiet regular eats his usual. Above him, the lantern flickers, as it has for a month."]],
        next: "fix",
      },
      fix: {
        say: [
          ["stage", "He stands on the stool, gives the bulb a quarter turn, and sits back down. It stops flickering."],
          ["chef", "I've been meaning to do that.", "flat"],
        ],
        next: "pay",
      },
      pay: {
        say: [
          ["stage", "He pays, and nods once."],
          ["chef", "…Thank you.", "nod"],
        ],
      },
    },
  },

  // ——— the night-shift nurse ———
  {
    id: "nurse-shift",
    kind: "scene",
    theme: "life",
    guest: "nurse",
    start: "in",
    nodes: {
      in: {
        say: [
          ["nurse", ["Twelve hours. Three codes. One man who wanted to tell me about his crypto.", "Kakatapos lang ng duty. Twelve hours, tatlong code, at isang pasyenteng nag-pitch sa'kin ng crypto."]],
          ["chef", "Sit. Extra egg. No arguments."],
        ],
        recall: {
          if: "tired",
          say: [
            ["nurse", "Twelve hours. Three codes. One man who wanted to tell me about his crypto."],
            ["chef", "Sit. Extra egg. Two long days at one counter tonight; the broth can take it."],
          ],
        },
        next: "moon",
      },
      moon: {
        say: [
          ["nurse", "He kept saying it would go to the moon. He was on a heart monitor."],
          ["chef", "Did it?", "brow"],
          ["nurse", "He's fine. The coin isn't."],
        ],
        ask: [
          { say: "That sounds like a brutal shift.", to: "brutal", tone: "tired" },
          { say: "How much did the coin drop?", to: "coin", tone: "playful" },
          { say: "Let her eat.", to: "eat", tone: "redirect" },
        ],
        idle: "pay",
      },
      brutal: {
        say: [
          ["nurse", "It was. Thanks."],
          ["chef", "Twelve hours is a long time to be the calm one in the room.", "nod"],
        ],
      },
      coin: {
        say: [
          ["nurse", "Ninety percent. He took it better than the bypass."],
          ["chef", "Healthier priorities than most of my old team.", "smile"],
        ],
      },
      eat: {
        say: [
          ["chef", "Yes."],
          ["stage", "The chef turns the radio down a notch and leaves her to it."],
        ],
      },
      pay: {
        say: [
          ["nurse", "Magkano?"],
          ["chef", "Wala. Same as always."],
          ["nurse", "And I'll leave it under the bowl. Same as always."],
          ["stage", "She tucks the coins under the bowl anyway."],
        ],
      },
    },
  },
  {
    id: "nurse-incident",
    kind: "scene",
    theme: "incidents",
    guest: "nurse",
    start: "in",
    nodes: {
      in: {
        say: [
          ["nurse", "Kuya, ano ba yung 'production incident'? May pasyente kanina, yun ang bukambibig."],
          ["chef", "A website stopped working for twenty minutes."],
          ["nurse", "May namatay ba?"],
          ["chef", "No."],
        ],
        next: "why",
      },
      why: {
        say: [
          ["nurse", "E bakit siya umiiyak?"],
          ["chef", "…I asked myself that for fifteen years.", "think"],
          ["nurse", "Did you find out?"],
          ["chef", "I opened a noodle shop. Ask me again in another fifteen.", "shrug"],
        ],
        next: "compliment",
      },
      compliment: {
        say: [
          ["chef", "You'd have made a terrible engineer. You know what actually matters.", "smile"],
          ["nurse", "Thank you…?"],
          ["chef", "It's the highest compliment I give. Extra egg."],
        ],
      },
    },
  },

  // ——— the delivery rider ———
  {
    id: "rider-quick",
    kind: "scene",
    theme: "life",
    guest: "rider",
    start: "in",
    nodes: {
      in: {
        say: [
          ["rider", ["Kuya, isa lang! Yung mabilis. May order pa ako sa kabilang kanto.", "Kuya! Isang bowl, mabilis lang, naka-on pa yung app ko."]],
          ["chef", "Instant?", "brow"],
          ["rider", "Hindi, yung masarap pero mabilis."],
          ["chef", "That's every customer's requirement. Sige.", "sigh"],
        ],
        next: "stars",
      },
      stars: {
        say: [
          ["stage", "He eats standing up, helmet still on, one eye on his phone."],
          ["rider", "Kuya, five stars ka sa'kin."],
          ["chef", "I don't have an app."],
          ["rider", "Kaya nga five stars."],
        ],
        next: "go",
      },
      go: {
        say: [
          ["stage", "His phone pings. He drops coins on the counter and is already halfway to his bike."],
          ["rider", "Salamat, Kuya! Babalik ako pag may order ulit sa area!"],
        ],
      },
    },
  },
  {
    id: "rider-rain",
    kind: "scene",
    theme: "life",
    guest: "rider",
    sky: ["rain", "storm"],
    start: "in",
    nodes: {
      in: {
        say: [
          ["stage", "The delivery rider comes in dripping, and the chef hands him a towel before he asks."],
          ["rider", "Salamat, Kuya. Basang-basa, pero on time pa rin."],
          ["chef", "Upo ka muna. Hindi tatakbo ang order."],
          ["rider", "Tatakbo, Kuya. Literal. Ako yung tatakbo."],
        ],
        next: "voucher",
      },
      voucher: {
        say: [
          ["rider", "Yung huling customer, nag-tip ng voucher. Para sa delivery app. Na ako mismo ang nagde-deliver."],
          ["chef", "So you can deliver to yourself.", "brow"],
          ["rider", "Free shipping pa!"],
        ],
        ask: [
          { say: "Ingat ka sa daan, ha.", to: "ingat", tone: "content" },
          { say: "How many orders tonight?", to: "count", tone: "open" },
          { say: "Pwede bang ibayad dito yung voucher?", to: "pay", tone: "playful" },
        ],
        idle: "dry",
      },
      ingat: {
        say: [
          ["rider", "Lagi, boss. Kailangan ko pa 'tong mga tuhod."],
          ["chef", "Ingat. The broth will be here next time.", "nod"],
        ],
      },
      count: {
        say: [
          ["rider", "Twenty-three. Pang-twenty-four 'tong sabaw. Para sa sarili ko."],
          ["chef", "Best order of the night.", "smile"],
        ],
      },
      pay: {
        say: [
          ["chef", "I take coins, vouchers, and good stories. That was a good story.", "smile"],
          ["rider", "Edi libre?"],
          ["chef", "Edi libre."],
        ],
      },
      dry: {
        say: [
          ["stage", "He drinks the broth straight from the bowl, hands back the towel folded, and zips up his jacket."],
          ["rider", "Sige, Kuya! Next time, mas mahaba yung kwento."],
        ],
      },
    },
  },

  // ——— Tita, from the sari-sari store ———
  {
    id: "tita-qr-menu",
    kind: "scene",
    theme: "life",
    guest: "tita",
    start: "in",
    nodes: {
      in: {
        say: [
          ["tita", ["Alam mo ba, yung bagong noodle shop sa kanto? May QR code na yung menu nila.", "Chismis lang, ha. Yung bagong noodle shop sa kanto, naka-QR code na ang menu."]],
          ["chef", "Our menu is on the wall."],
          ["tita", "Kaya nga. Nasa wall pa. Hay naku."],
        ],
        next: "advice",
      },
      advice: {
        say: [
          ["tita", "Dapat mag-online ka na. Yung pamangkin ko, marunong gumawa ng website. Mura lang."],
          ["chef", "I used to build websites, Tita. That's why I make noodles.", "flat"],
        ],
        ask: [
          { say: "Ano pa ang balita, Tita?", to: "news", tone: "open" },
          { say: "Online na po kami. Spiritually.", to: "spirit", tone: "playful" },
          { say: "Kain muna tayo, Tita.", to: "kain", tone: "redirect" },
        ],
        idle: "pandesal",
      },
      news: {
        say: [
          ["tita", "Yung kapitbahay ko, nag-resign sa IT. Nagtayo ng… noodle shop."],
          ["stage", "Tita looks at the chef. The chef looks at the broth."],
          ["chef", "It's going around.", "shrug"],
        ],
      },
      spirit: {
        say: [
          ["tita", "Ay, pilosopo rin 'to."],
          ["chef", "Nahawa sa'kin.", "smile"],
        ],
      },
      kain: {
        say: [
          ["tita", "Ay, oo nga. Sige, isa nga. Extra sabaw."],
          ["chef", "Always, Tita.", "nod"],
        ],
      },
      pandesal: {
        say: [
          ["stage", "Tita sets a paper bag of pandesal on the counter, for later."],
          ["tita", "Para sa'yo 'yan. Ang payat mo na."],
          ["chef", "Salamat, Tita.", "smile"],
        ],
      },
    },
  },
  {
    id: "tita-gulay",
    kind: "scene",
    theme: "life",
    guest: "tita",
    start: "in",
    nodes: {
      in: {
        say: [
          ["tita", "Ilang taon ka nga sa IT? Sayang ang sweldo mo dun."],
          ["chef", "Fifteen. Mas sayang yung oras.", "shrug"],
          ["tita", "Sus. Pilosopo."],
        ],
        next: "gulay",
      },
      gulay: {
        say: [["tita", "Ikaw naman, anak. Kumakain ka ba ng gulay?"]],
        ask: [
          { say: "Opo, Tita.", to: "opo", tone: "agree" },
          { say: "Hindi po masyado.", to: "hindi", tone: "open" },
          { say: "Spring onion counts, di ba?", to: "onion", tone: "playful" },
        ],
        idle: "cat",
      },
      opo: {
        say: [
          ["tita", "Talaga? Tingnan nga kita."],
          ["stage", "Tita looks the visitor up and down, unconvinced, then nods once."],
          ["chef", "You passed. Most people don't.", "nod"],
        ],
      },
      hindi: {
        say: [
          ["tita", "Ay, kaya pala. Kuya, dagdagan mo ng pechay yung susunod niyang bowl."],
          ["chef", "Pechay. Noted.", "nod"],
        ],
      },
      onion: {
        say: [
          ["tita", "Hindi! Garnish lang 'yan."],
          ["chef", "She's right. It's decoration with ambitions.", "shrug"],
        ],
      },
      cat: {
        say: [
          ["tita", "Pati yung pusa mo, ang payat."],
          ["cat", "mrow"],
          ["chef", "Tatlong beses na siyang naghapunan ngayon, Tita.", "cat"],
          ["tita", "Kulang pa."],
        ],
      },
    },
  },
];
