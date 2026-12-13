import type { Scenario } from "../types";

/**
 * The craft: architecture, AI and side projects. Chats the chef starts,
 * about the work he left and the habits that followed him to the counter.
 */
export const CRAFT: Scenario[] = [
  // ——— architecture ———
  {
    id: "craft-distributed-kitchen",
    kind: "chat",
    theme: "architecture",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["I once built a distributed kitchen.", "Before this shop, I built a distributed kitchen."]],
          ["chef", "One service boiled water. Another managed noodles. A third handled eggs."],
        ],
        recall: {
          if: "kubernetes",
          say: [
            ["chef", "You put Kubernetes in my kitchen tonight, so you'll appreciate this. I once built a distributed kitchen.", "brow"],
            ["chef", "One service boiled water. Another managed noodles. A third handled eggs."],
          ],
        },
        ask: [
          { say: "What happened?", to: "happened" },
          { say: "Did it scale?", to: "scale", tone: "playful" },
          { say: "Was the egg service at least reliable?", to: "egg", tone: "absurd" },
          { say: "I'd rather just eat.", to: "eat", tone: "decline" },
        ],
      },
      happened: {
        say: [
          ["stage", "The chef stirs the broth for a moment."],
          ["chef", "We bought a bigger pot.", "flat"],
          ["chef", "Best migration I ever led. Nobody wrote a blog post about it."],
        ],
      },
      scale: {
        say: [
          ["chef", "Beautifully. It could serve ten thousand eggs a second.", "nod"],
          ["chef", "We had eleven customers. Most of them wanted soup."],
        ],
      },
      egg: {
        say: [
          ["chef", "The egg service was the only one that worked. Nobody knew who owned it.", "think"],
          ["chef", "It's probably still running somewhere. Boiling eggs for no one. Perfect uptime."],
        ],
      },
      eat: { say: [["chef", "Good. One pot, one bowl, no network in between.", "nod"]] },
    },
  },
  {
    id: "craft-rewrite",
    kind: "chat",
    theme: "architecture",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Something's been brewing on your side of the counter. Go on.", "You've been looking at the menu like it owes you money. What's on your mind?"]]],
        ask: [
          { say: "I think we need to rewrite everything.", to: "why", sets: "rewrite" },
          { say: "Nothing much. Just noodles.", to: "noodles", tone: "decline" },
        ],
      },
      why: {
        say: [
          ["chef", "Everything. A big word. I used to say it every spring.", "brow"],
          ["chef", "What problem would disappear if you did?", "think"],
        ],
        ask: [
          { say: "The existing system is difficult to maintain.", to: "maintain", tone: "frustrated" },
          { say: "We could use newer technology.", to: "newer" },
          { say: "I just want a clean start.", to: "clean" },
          { say: "I haven't really thought about it.", to: "unsure", tone: "unsure" },
        ],
      },
      maintain: {
        say: [
          ["chef", "Code that fights back every day wears people down. That one's real."],
          ["chef", "In my experience it's rarely the whole thing. It's a few files everybody is afraid to open.", "think"],
          ["chef", "Those might want a different recipe than everything. Or not. You've seen the files; I've seen a pot."],
        ],
      },
      newer: {
        say: [
          ["chef", "Newer technology fixes some old problems. It also brings its own, freshly made.", "shrug"],
          ["chef", "Sometimes that's a good trade. My old stove really did catch fire. The new one only hisses."],
        ],
      },
      clean: {
        say: [
          ["chef", "A clean start. I understand that one better than you'd think.", "smile"],
          ["stage", "The chef gestures at the shop, the pot, the cat."],
          ["chef", "I left a whole career for a clean kitchen. It was dirty by Thursday. I still don't regret it."],
        ],
      },
      unsure: {
        say: [
          ["chef", "That's an honest answer. Most rewrites start there. They just find out later.", "nod"],
          ["chef", "Maintenance, newer tools, a clean slate. Those are different reasons. Probably different recipes."],
        ],
      },
      noodles: { say: [["chef", "Noodles. No migration plan required.", "nod"]] },
    },
  },
  {
    id: "craft-it-depends",
    kind: "chat",
    theme: "architecture",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Question for you. Is a distributed kitchen better than a single kitchen?", "Settle something for me. One big kitchen, or many small ones?"], "think"]],
        ask: [
          { say: "It depends.", to: "depends" },
          { say: "Distributed, obviously.", to: "distributed", tone: "ambitious" },
          { say: "Single. Always.", to: "single" },
          { say: "I'm not answering that.", to: "pass", tone: "decline" },
        ],
      },
      depends: {
        say: [
          ["chef", "Congratulations. You are already more qualified than several consultants I've met.", "smile"],
          ["chef", "They said the same thing. It took them six weeks and a steering committee."],
        ],
      },
      distributed: {
        say: [
          ["chef", "Sometimes, yes. Four cities and one pot, you need more kitchens.", "nod"],
          ["chef", "I had one city. I built four kitchens anyway. That was a different problem. Mine."],
        ],
      },
      single: {
        say: [
          ["chef", "Usually. Until the queue goes round the block twice. Then 'always' gets expensive.", "shrug"],
          ["chef", "I said 'always' for twenty years. Then I met a lunch rush."],
        ],
      },
      pass: { say: [["chef", "Wise. Every answer to that question ends at a whiteboard.", "nod"]] },
    },
  },
  {
    id: "craft-simplicity",
    kind: "chat",
    theme: "architecture",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["Simplest bowl on the menu: broth, noodles, one egg. Best seller for nine years.", "The plain bowl outsells everything else here. Broth, noodles, egg."]],
          ["chef", "Simple wins. Usually."],
        ],
        ask: [
          { say: "I don't think simplicity is always better.", to: "concede", tone: "disagree" },
          { say: "Agreed. Less is more.", to: "agree", tone: "agree" },
          { say: "What about the Forbidden Broth?", to: "forbidden", tone: "playful" },
          { say: "More noodles, please.", to: "more", tone: "more" },
        ],
      },
      concede: {
        say: [
          ["chef", "Of course it isn't. I use a pressure cooker for a reason.", "nod"],
          ["chef", "Simplicity is useful. Oversimplification is just another kind of mistake."],
          ["chef", "I once made a ramen with three ingredients. It was salt water. The customer was very polite about it."],
        ],
      },
      agree: {
        say: [
          ["chef", "Less is more, right up until it's less. Then it's just less.", "think"],
          ["chef", "Somewhere between the two is a recipe. I'm still looking for it."],
        ],
      },
      forbidden: {
        say: [
          ["stage", "For a second, the broth glows faintly violet."],
          ["chef", "We don't talk about the Forbidden Broth.", "stare"],
          ["stage", "The glow fades. The chef keeps stirring as if nothing happened."],
        ],
        do: "glow",
      },
      more: {
        say: [
          ["stage", "The chef sets down another bowl. Broth, noodles, one egg."],
          ["chef", "See? Simple.", "smile"],
        ],
        do: "refill",
        sound: "clink",
      },
    },
  },
  {
    id: "craft-kubernetes",
    kind: "chat",
    theme: "architecture",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["The kitchen's been running smoothly all week. Suspiciously smoothly.", "Not one thing has gone wrong in here for days. I don't trust it."], "think"]],
        ask: [
          { say: "We should deploy Kubernetes into the kitchen.", to: "k8s", tone: "playful", sets: "kubernetes" },
          { say: "Don't jinx it.", to: "jinx" },
          { say: "Then leave it alone.", to: "alone", tone: "agree" },
        ],
      },
      k8s: {
        say: [
          ["chef", "Fine.", "flat"],
          ["stage", "A tiny server rack appears beside the pot, its little lights blinking with enormous importance."],
          ["chef", "There. The noodles now restart themselves whenever they feel unhealthy. Which is constantly."],
          ["chef", "Next, the egg needs a YAML file.", "stare"],
        ],
        do: "rack",
        ask: [
          { say: "I'll write it.", to: "yaml", tone: "ambitious" },
          { say: "Turn it off, please.", to: "off" },
          { say: "Give the cat admin access.", to: "cat", tone: "absurd" },
        ],
      },
      yaml: {
        say: [
          ["chef", "Wonderful. Four hundred lines, three of them indentation errors.", "nod"],
          ["chef", "The egg is still an egg. It is now an egg with a manifest."],
        ],
      },
      off: {
        say: [
          ["chef", "Turning it off takes two quarters and a migration plan.", "sigh"],
          ["stage", "The chef reaches behind the rack and pulls out the plug. The lights go dark."],
          ["chef", "Don't tell the platform team."],
        ],
      },
      cat: {
        say: [
          ["stage", "The cat climbs onto the server rack. It is warm. He settles in."],
          ["cat", "prrt"],
          ["chef", "Uptime is now the cat's decision. Honestly, that was always true.", "cat"],
        ],
      },
      jinx: {
        say: [
          ["chef", "Too late. I said 'smoothly' out loud.", "flat"],
          ["chef", "The broth heard. It's already thinking about boiling over."],
        ],
      },
      alone: {
        say: [
          ["chef", "The hardest thing in engineering. Nobody ever got promoted for it.", "nod"],
          ["stage", "The chef does nothing to the kitchen, with great care."],
        ],
      },
    },
  },
  {
    id: "craft-review-committee",
    kind: "chat",
    theme: "architecture",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["I sat on an architecture review committee once. Eight people. One whiteboard.", "Did I ever tell you about the architecture review committee? Eight of us. One marker that worked."]]],
        recall: {
          if: "meeting",
          say: [["chef", "You've had one meeting today already, so here's another, safely in the past. I sat on an architecture review committee once."]],
        },
        ask: [
          { say: "What did you review?", to: "what" },
          { say: "Did anything get approved?", to: "approved" },
          { say: "Sounds like my week.", to: "week", tone: "frustrated" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      what: {
        say: [
          ["stage", "An enormous architecture diagram unrolls down the counter, past the cat, and off the end."],
          ["chef", "A button. We reviewed a button. This is the diagram for the button.", "flat"],
        ],
        do: "diagram",
      },
      approved: {
        say: [
          ["chef", "One thing. A proposal to hold fewer reviews.", "nod"],
          ["chef", "It needed three reviews.", "stare"],
        ],
      },
      week: {
        say: [
          ["chef", "Reviews that go round in circles take more out of people than the work does.", "sigh"],
          ["chef", "Have an egg. It needs nobody's sign-off."],
        ],
      },
      else: { say: [["chef", "Gladly. I've reviewed enough for one lifetime.", "nod"]] },
    },
  },
  {
    id: "craft-four-seconds",
    kind: "chat",
    theme: "architecture",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["Tatlong linggo kong pinabilis 'yung kulo ng sabaw.", "Alam mo, tatlong linggo kong inayos 'yung pagkulo ng sabaw."]],
          ["chef", "Apat na segundo. 'Yun ang na-save ko.", "nod"],
        ],
        ask: [
          { say: "Sulit ba?", to: "worth" },
          { say: "Paano?", to: "how" },
          { say: "Four seconds is four seconds.", to: "fair", tone: "disagree" },
          { say: "Kakain na lang ako.", to: "eat", tone: "decline" },
        ],
      },
      worth: {
        say: [
          ["chef", "Twenty minutes naghihintay ang customer kasi madaldal ako. Nandun pa rin 'yung apat na segundo, somewhere.", "shrug"],
        ],
      },
      how: {
        say: [
          ["chef", "Copper pot. Takip. Spreadsheet. At maraming oras na nakatayo lang, nakatitig sa tubig.", "think"],
          ["chef", "Walang customer na nakapansin. 'Yung pusa, napansin. Hindi siya natuwa."],
          ["cat", "…"],
        ],
      },
      fair: {
        say: [
          ["chef", "Totoo. Sa isang libong bowl, isang oras 'yan.", "nod"],
          ["chef", "Mga apatnapu lang ang sine-serve ko sa isang gabi. So tama ka. Hindi lang dito."],
        ],
      },
      eat: { say: [["chef", "Sige. Mainit pa. Mas mabilis pa nga ng apat na segundo.", "smile"]] },
    },
  },
  {
    id: "craft-egg-interface",
    kind: "chat",
    theme: "architecture",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["I once wrote an interface for the egg.", "Years ago, I put the egg behind an interface."]],
          ["chef", "In case we ever needed a different egg.", "think"],
        ],
        ask: [
          { say: "Did you ever need a different egg?", to: "never" },
          { say: "Abstractions are useful, though.", to: "useful", tone: "disagree" },
          { say: "That sounds very enterprise.", to: "enterprise", tone: "playful" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      never: {
        say: [
          ["chef", "Twelve years. Same egg.", "flat"],
          ["chef", "The interface is still there. It's load-bearing now. Nobody knows why."],
        ],
        recall: {
          if: "rewrite",
          say: [
            ["chef", "Twelve years. Same egg.", "flat"],
            ["chef", "The interface is still there, load-bearing. You said you'd rewrite everything. This is where you'd start.", "brow"],
          ],
        },
      },
      useful: {
        say: [
          ["chef", "They are. I'd be lost without a few.", "nod"],
          ["chef", "The good ones turn up after the second egg. Mine turned up before the first."],
        ],
      },
      enterprise: {
        say: [
          ["chef", "It was. The egg had a factory, a provider and a strategy.", "stare"],
          ["chef", "It still took seven minutes to boil."],
        ],
      },
      else: { say: [["chef", "Of course. The egg prefers not to discuss it either.", "shrug"]] },
    },
  },

  // ——— AI ———
  {
    id: "craft-ai-replace-myself",
    kind: "chat",
    theme: "ai",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["I tried replacing myself with an AI agent.", "Last month I tried to replace myself with an AI agent. For one evening."]]],
        ask: [
          { say: "How did that go?", to: "went" },
          { say: "Why would you do that?", to: "why" },
          { say: "I use AI agents a lot, actually.", to: "use", tone: "open" },
          { say: "More noodles, please.", to: "more", tone: "more" },
        ],
      },
      went: {
        say: [
          ["stage", "A small, earnest robot appears on the counter, holding a very long list."],
          ["chef", "It created a detailed implementation plan for boiling water.", "flat"],
          ["chef", "The customers left."],
          ["stage", "The robot adds a step to the plan. The water has still not been boiled."],
        ],
        do: "robot",
      },
      why: {
        say: [
          ["chef", "Curiosity. Also, I wanted an evening off.", "shrug"],
          ["chef", "I got neither. I spent the evening approving its plans."],
        ],
      },
      use: {
        say: [
          ["chef", "Then you've had better luck than I did. Mine was very confident about water.", "smile"],
          ["chef", "What do you use them for?"],
        ],
        ask: [
          { say: "The boring code I'd rather not type.", to: "boring" },
          { say: "Thinking out loud.", to: "thinking" },
          { say: "Honestly, almost everything.", to: "everything", tone: "ambitious" },
          { say: "Let's leave it there.", to: "leave", tone: "decline" },
        ],
      },
      boring: {
        say: [
          ["chef", "The best use of any tool. I'd pay good money for something that peels garlic.", "nod"],
        ],
      },
      thinking: {
        say: [
          ["chef", "I do that with the cat. He's cheaper, but he never replies.", "cat"],
          ["cat", "mrrp"],
          ["chef", "…That was a reply. I stand corrected."],
        ],
      },
      everything: {
        say: [
          ["chef", "Then you know where they shine better than I do. That takes real hours to learn.", "nod"],
          ["chef", "I'm a cook now. I mostly know where things burn."],
        ],
      },
      leave: { say: [["chef", "Fair enough.", "nod"]] },
      more: {
        say: [
          ["stage", "The chef sets down another bowl, no plan required."],
          ["chef", "Made by hand. Fully deterministic."],
        ],
        do: "refill",
        sound: "clink",
      },
    },
  },
  {
    id: "craft-ai-job",
    kind: "chat",
    theme: "ai",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["People ask me lately whether the machines will take their jobs.", "That question comes up at this counter every week now. Whether AI will take the job."]],
          ["chef", "Where do you land on it?", "think"],
        ],
        ask: [
          { say: "Honestly? I'm a bit worried.", to: "worried", tone: "unsure" },
          { say: "I think it'll be fine.", to: "fine", tone: "content" },
          { say: "I'm excited, actually.", to: "excited", tone: "ambitious" },
          { say: "I'd rather not think about it tonight.", to: "tonight", tone: "decline" },
        ],
      },
      worried: {
        say: [
          ["chef", "That's a reasonable thing to worry about. It's your living, not a hobby.", "nod"],
          ["chef", "I don't know how it goes. Anyone who says they're sure is usually selling a course."],
          ["chef", "Kumain ka muna. The question will still be there. The soup won't stay hot."],
        ],
      },
      fine: {
        say: [
          ["chef", "Maybe. I've been wrong in both directions before, so I won't argue.", "shrug"],
          ["chef", "The job changed under me every few years for thirty years. It never asked permission once."],
        ],
      },
      excited: {
        say: [
          ["chef", "Good. Someone at this counter should be.", "smile"],
          ["chef", "The curious ones usually find the interesting parts first. I hope you find some good ones."],
        ],
      },
      tonight: { say: [["chef", "Fair. Tonight is for soup.", "nod"]] },
    },
  },
  {
    id: "craft-ai-mystery-code",
    kind: "chat",
    theme: "ai",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["A customer showed me some code last week. Very tidy.", "Someone sat right there last week with a laptop full of very tidy code."]],
          ["chef", "Nobody on the team could tell me what it did.", "brow"],
        ],
        ask: [
          { say: "That happens with human code too.", to: "human", tone: "disagree" },
          { say: "We have some of that at work.", to: "work", tone: "frustrated" },
          { say: "Did it work?", to: "worked" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      human: {
        say: [
          ["chef", "True. I wrote plenty of it myself, no help needed.", "nod"],
          ["chef", "The only difference now is speed. We can produce confusion at scale."],
        ],
      },
      work: {
        say: [
          ["chef", "That's an uncomfortable thing to maintain. Somebody always ends up owning what nobody understands.", "sigh"],
          ["chef", "In my day it was whoever asked one question in the review. Curiosity was a career risk."],
        ],
      },
      worked: {
        say: [
          ["chef", "Perfectly. Until it didn't.", "stare"],
          ["chef", "Then it was a mystery novel with no author and no last chapter."],
        ],
      },
      else: { say: [["chef", "Of course. Tidy code, untidy evening. Let's not.", "nod"]] },
    },
  },
  {
    id: "craft-ai-subscriptions",
    kind: "chat",
    theme: "ai",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["The month before I retired, I counted my AI subscriptions.", "I added up my AI subscriptions once. Before the shop."], "think"]],
        ask: [
          { say: "How many?", to: "many" },
          { say: "Were they worth it?", to: "worth" },
          { say: "I pay for a few myself.", to: "few", tone: "open" },
          { say: "I'll just eat.", to: "eat", tone: "decline" },
        ],
      },
      many: {
        say: [
          ["chef", "Six. Three of them summarised the other three.", "flat"],
          ["chef", "I cancelled all of them and bought this pot. The pot has never once announced a new pricing tier."],
        ],
      },
      worth: {
        say: [
          ["chef", "One of them was. I couldn't tell you which.", "shrug"],
          ["chef", "That was the problem, really."],
        ],
      },
      few: {
        say: [
          ["chef", "If they earn their keep, that's just tools. I pay for good knives.", "nod"],
          ["chef", "My trouble was paying for the feeling of keeping up. That one never ships."],
        ],
      },
      eat: { say: [["chef", "Good. This one's included.", "smile"]] },
    },
  },
  {
    id: "craft-ai-prompt",
    kind: "chat",
    theme: "ai",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["A young man sat there for forty minutes writing the perfect prompt for a noodle recipe.", "Last week someone spent forty minutes at this counter perfecting a prompt for a ramen recipe."]],
          ["chef", "I was standing right here. Holding noodles.", "stare"],
        ],
        ask: [
          { say: "Did it work?", to: "result" },
          { say: "Prompting is a real skill, to be fair.", to: "skill", tone: "disagree" },
          { say: "Why didn't he just ask you?", to: "ask", tone: "playful" },
          { say: "I think I'll just sit here.", to: "sit", tone: "decline" },
        ],
      },
      result: {
        say: [
          ["chef", "Beautifully. He got a recipe.", "nod"],
          ["chef", "By then I'd made him a bowl. He ate it while reading the recipe."],
        ],
      },
      skill: {
        say: [
          ["chef", "It is. And most of it turned out to be knowing what you want.", "think"],
          ["chef", "That was always the hard part. Before the machines, too."],
        ],
      },
      ask: {
        say: [
          ["chef", "I'm not on the internet. Very poor discoverability.", "flat"],
          ["stage", "A rubber duck turns up on the counter beside the bowl. Nobody saw it arrive."],
          ["chef", "He's the best listener in the shop. Never answers, so you end up working it out yourself."],
        ],
        do: "duck",
        sound: "squeak",
      },
      sit: { say: [["chef", "Sit as long as you like. No prompt required.", "smile"]] },
    },
  },
  {
    id: "craft-ai-across-the-street",
    kind: "chat",
    theme: "ai",
    start: "open",
    nodes: {
      open: {
        say: [
          ["stage", "Across the street, a lantern flickers on above a brand-new noodle shop."],
          ["chef", ["They're AI-powered now. Twice this week someone asked when I'm doing the same.", "See that? AI-powered noodles. Customers keep asking when I'll catch up."], "flat"],
        ],
        do: "rival",
        ask: [
          { say: "Are you going to?", to: "going" },
          { say: "What would that even mean for noodles?", to: "mean", tone: "playful" },
          { say: "Maybe it's worth a try.", to: "try", tone: "disagree" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      going: {
        say: [
          ["chef", "When I know what it would fix.", "shrug"],
          ["chef", "My old company did it the other way round. We adopted it because the company across the street did."],
          ["chef", "Success was measured by whether we'd adopted it. We had. Big quarter."],
        ],
      },
      mean: {
        say: [
          ["chef", "I asked. It's a chatbot that recommends the same three bowls I already sell.", "flat"],
          ["chef", "Business is good over there. I'm happy for them. Mostly."],
        ],
      },
      try: {
        say: [
          ["chef", "Maybe it is. If they really make better soup, I should know.", "think"],
          ["chef", "I'll go over tomorrow and eat there. That's the only benchmark I trust."],
        ],
      },
      else: { say: [["chef", "Gladly. I'd rather not look at that lantern all night.", "nod"]] },
    },
  },
  {
    id: "craft-ai-docs",
    kind: "chat",
    theme: "ai",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["My last team generated documentation for everything. Six hundred pages a week.", "Near the end, my old team had an AI write the docs. Six hundred pages a week."]]],
        ask: [
          { say: "Did anyone read it?", to: "read" },
          { say: "Still better than no docs.", to: "better", tone: "disagree" },
          { say: "We're drowning in that at work.", to: "drowning", tone: "frustrated" },
          { say: "I'd rather not talk shop.", to: "drop", tone: "decline" },
        ],
      },
      read: {
        say: [
          ["chef", "An AI did. It summarised it into a shorter document.", "flat"],
          ["chef", "Nobody read that either. Somewhere there's a summary of a summary. I hope it's at peace."],
        ],
      },
      better: {
        say: [
          ["chef", "Fair. Something written beats nothing written. Some weeks barely, but it beats it.", "nod"],
          ["chef", "I've debugged with neither. I'd take the six hundred pages. Then I'd complain about them."],
        ],
      },
      drowning: {
        say: [
          ["chef", "Digging through hundreds of pages for the one line that's still true is real work. Nobody plans for it.", "sigh"],
          ["chef", "The best documentation I ever had was a person who remembered. Hard to generate."],
        ],
      },
      drop: { say: [["chef", "Of course. The shop has no documentation either. It's very restful.", "smile"]] },
    },
  },

  // ——— side projects ———
  {
    id: "craft-side-count",
    kind: "chat",
    theme: "side",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["How many unfinished side projects do you have?", "Be honest. How many unfinished side projects?"], "brow"]],
        ask: [
          { say: "One or two.", to: "few", tone: "content" },
          { say: "More than I'd like to admit.", to: "many", sets: "side-projects" },
          { say: "I have lost count.", to: "lost", tone: "playful", sets: "side-projects" },
          { say: "I'm planning another one right now.", to: "another", tone: "ambitious", sets: "side-projects" },
        ],
      },
      few: {
        say: [
          ["chef", "Very restrained. Suspicious, but restrained.", "brow"],
          ["chef", "Either you finish things, or one of those two is enormous. Both are impressive."],
        ],
      },
      many: {
        say: [
          ["chef", "More than you'd like is the standard amount. I've never met anyone with fewer.", "nod"],
          ["chef", "Mine are in a drawer. Every few years I open it, say hello, and close it again."],
        ],
      },
      lost: {
        say: [
          ["chef", "I tried counting mine once.", "think"],
          ["chef", "I stopped halfway to start a project for counting them. You can guess how that went."],
        ],
      },
      another: {
        say: [
          ["chef", "Of course you are. Have another egg.", "stare"],
          ["stage", "Outside, the moon looks suspiciously like an egg."],
        ],
        do: "eggMoon",
      },
    },
  },
  {
    id: "craft-after-hours",
    kind: "chat",
    theme: "side",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["People sit down and tell me they should stop coding after work. Then they order, and open a laptop.", "Half my late customers say they'll stop coding at night. Then the laptop comes out with the soup."]]],
        ask: [
          { say: "I actually enjoy building things after work.", to: "enjoy", tone: "ambitious" },
          { say: "I feel like I should be building more.", to: "should", tone: "unsure" },
          { say: "After work, I just want noodles.", to: "noodles", tone: "content" },
          { say: "I'd rather not talk about work.", to: "drop", tone: "decline" },
        ],
      },
      enjoy: {
        say: [
          ["chef", "Good. Enjoying the work is a perfectly reasonable reason to do it.", "nod"],
          ["chef", "Just remember that enjoyment and obligation are different ingredients."],
        ],
      },
      should: {
        say: [
          ["chef", "That 'should' gets loud after dark. Plenty of people sit here carrying it.", "nod"],
          ["chef", "Wanting to build and feeling you ought to are different ingredients. From the outside, they look the same.", "think"],
        ],
      },
      noodles: {
        say: [
          ["chef", "The finest side project there is. Ships in eight minutes. Nobody asks for a roadmap.", "smile"],
        ],
      },
      drop: { say: [["chef", "Of course. The laptop can stay in the bag.", "nod"]] },
    },
  },
  {
    id: "craft-first-star",
    kind: "chat",
    theme: "side",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Do you remember your first GitHub star?", "Small question. Your first GitHub star. Do you remember it?"], "think"]],
        ask: [
          { say: "Yes. I still think about it.", to: "yes", tone: "content" },
          { say: "Still waiting for my first.", to: "waiting" },
          { say: "I maintain open source. Stars are the easy part.", to: "maintain" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      yes: {
        say: [
          ["chef", "Me too. A stranger, somewhere, pressed a button.", "smile"],
          ["chef", "I bought myself a bowl of noodles that night. Possibly that's how all this started."],
        ],
      },
      waiting: {
        say: [
          ["chef", "Mine came eleven months in. From a bot, it turned out.", "shrug"],
          ["chef", "I counted it anyway. A star is a star. Some of them are just very automated."],
        ],
      },
      maintain: {
        say: [
          ["chef", "Then you know the hard part is the issues. Strangers asking for things, politely or not.", "nod"],
          ["chef", "Half the world's software runs on someone's evenings. Thank you, for whatever thanks from a noodle shop is worth."],
          ["stage", "The chef slips an extra egg into the bowl without a word."],
        ],
      },
      else: { say: [["chef", "Sure. Stars are a funny thing to talk about indoors anyway.", "shrug"]] },
    },
  },
  {
    id: "craft-weekend-project",
    kind: "chat",
    theme: "side",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Lahat ng weekend project ko, iisa ang estimate. Dalawang araw.", "Napansin ko, lahat ng 'weekend project' pare-pareho ang estimate. Dalawang araw."], "think"]],
        ask: [
          { say: "Anim na buwan na 'yung akin.", to: "six", tone: "playful" },
          { say: "Design ako nang design. Hindi ako nagsi-ship.", to: "design" },
          { say: "'Yung akin, two days talaga.", to: "two", tone: "disagree" },
          { say: "Kakain na lang ako.", to: "eat", tone: "decline" },
        ],
      },
      six: {
        say: [
          ["chef", "Anim na buwan? Weekend pa rin 'yan. Mahabang weekend lang.", "flat"],
          ["chef", "May logo na ba? Kapag may logo na, hindi na 'yan weekend. Relasyon na 'yan."],
        ],
      },
      design: {
        say: [
          ["chef", "Sa design, perfect pa ang lahat. Sa pag-ship, may tao nang gagamit.", "think"],
          ["chef", "Parehong okay na hobby. Isa lang ang may bug reports."],
        ],
      },
      two: {
        say: [
          ["chef", "Totoo? Mas bihira ka pa sa standup na natapos on time.", "brow"],
          ["chef", "Marunong kang tumigil sa tamang oras. 'Yun ang hindi natuturo."],
        ],
      },
      eat: { say: [["chef", "Sige. Ito, isang upuan lang talaga.", "smile"]] },
    },
  },
  {
    id: "craft-monetise-the-cat",
    kind: "chat",
    theme: "side",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["A man asked me today how I'd monetise the cat.", "Someone wanted to know my plan for monetising the cat."], "cat"],
          ["cat", "…"],
        ],
        ask: [
          { say: "How would you?", to: "how", tone: "playful" },
          { say: "People ask me that about my projects.", to: "pressure", tone: "frustrated" },
          { say: "Honestly, I'd like mine to earn something.", to: "earn", tone: "ambitious" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      how: {
        say: [
          ["chef", "A premium petting tier. Ad-supported naps.", "stare"],
          ["cat", "mrow"],
          ["chef", "He declined. He's not a product. He barely agrees to be a cat."],
        ],
      },
      pressure: {
        say: [
          ["chef", "It's tiring when every nice thing you make gets asked for a business plan.", "sigh"],
          ["chef", "Some things exist because someone wanted to make them. That used to be enough of a reason. It still is, here."],
        ],
      },
      earn: {
        say: [
          ["chef", "That's a fine thing to want. Being paid for what you'd build anyway is a good deal.", "nod"],
          ["chef", "This shop started as a hobby. Now it pays for the rice. I like it more, not less. Most nights."],
        ],
      },
      else: { say: [["chef", "Of course. The cat thanks you for your discretion.", "cat"]] },
    },
  },
  {
    id: "craft-after-release",
    kind: "chat",
    theme: "side",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["I built an app once that nobody asked for. A timer for noodles.", "Years ago I made a noodle timer app. Nobody had asked for one."]],
          ["chef", "Released it on a Sunday. By Monday I'd lost interest."],
        ],
        recall: {
          if: "side-projects",
          say: [
            ["chef", "Para sa'yo 'to, dami mong side project eh. I once built a noodle timer nobody asked for.", "smile"],
            ["chef", "Released it on a Sunday. By Monday I'd lost interest."],
          ],
        },
        ask: [
          { say: "Same thing happens to me.", to: "same" },
          { say: "Did anyone use it?", to: "used" },
          { say: "Why do you think you lost interest?", to: "why" },
          { say: "More noodles, please.", to: "more", tone: "more" },
        ],
      },
      same: {
        say: [
          ["chef", "Release is a strange finish line. Most of the fun is on the way to it.", "think"],
          ["chef", "Afterwards it's just a thing that exists. That's allowed, too."],
        ],
      },
      used: {
        say: [
          ["chef", "Three people. Two of them were me, on two phones.", "flat"],
          ["chef", "The third sent a feature request. I've been avoiding it for four years."],
        ],
      },
      why: {
        say: [
          ["chef", "I'm not sure. Maybe the building was the point, and the app was just the receipt.", "think"],
          ["stage", "The chef lets that sit, and goes back to the broth."],
        ],
      },
      more: {
        say: [
          ["stage", "The chef sets down another bowl."],
          ["chef", "No release date. It's ready when it's ready.", "smile"],
        ],
        do: "refill",
        sound: "clink",
      },
    },
  },
];
