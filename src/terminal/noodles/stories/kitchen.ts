import type { Scenario } from "../types";

/**
 * Questionable Kitchen Decisions: the chef asks the visitor, as an unofficial
 * advisor, about something going on in the shop. Short, optional, and nobody
 * is graded: bad advice makes something funny happen in the drawing, never
 * anything worse.
 */
export const KITCHEN: Scenario[] = [
  {
    id: "kitchen-friday-broth",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          [
            "chef",
            [
              "I'm considering replacing our broth recipe five minutes before closing. Thoughts?",
              "New broth recipe. I was going to switch it over tonight, five minutes before closing. Thoughts?",
            ],
            "think",
          ],
        ],
        ask: [
          { say: "Test the recipe first.", to: "test", tone: "agree" },
          { say: "Keep the old broth available.", to: "both" },
          { say: "Deploy directly to the pot.", to: "pot", tone: "absurd" },
          { say: "Schedule a stakeholder alignment meeting.", to: "meeting", tone: "playful" },
        ],
      },
      test: {
        say: [
          ["chef", "Small batch, then. One ladle.", "nod"],
          ["stage", "The chef tastes a spoonful, waits, and tastes another."],
          ["chef", "It's fine. Slightly boring. That's the highest compliment a release can get."],
        ],
      },
      both: {
        say: [
          ["chef", "Two pots. Old broth on the left, new on the right. Only one stove."],
          ["stage", "Both pots come to the boil at once. A ridiculous cloud of steam rolls across the counter."],
          ["chef", "Zero downtime. Zero visibility. I'll take it.", "shrug"],
        ],
        do: "cloud",
      },
      pot: {
        say: [
          ["stage", "The chef tips the new recipe straight into the pot, then slowly hangs a TEMPORARY OUTAGE sign from the beam."],
          ["chef", "It tastes like a Friday.", "flat"],
          ["chef", "Your bowl came from the old batch. I'm not a monster."],
        ],
        do: "outage",
      },
      meeting: {
        say: [
          ["chef", "Good. Stakeholders: me, the broth, the cat. I'll send the invite."],
          ["stage", "The cat stands, stretches, and walks out into the night without accepting."],
          ["chef", "Declined, no reason given. Very senior of him.", "cat"],
        ],
        do: "catLeaves",
      },
    },
  },
  {
    id: "kitchen-noodle-agent",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["A consultant says we need an autonomous noodle agent. Should we proceed?", "I've been told the shop needs an autonomous noodle agent. Should we proceed?"], "think"],
        ],
        ask: [
          { say: "What problem are we solving?", to: "problem", tone: "open" },
          { say: "Let the agent cook one bowl first.", to: "pilot", tone: "agree" },
          { say: "Replace the entire kitchen.", to: "replace", tone: "absurd" },
          { say: "Ask the cat.", to: "cat", tone: "playful" },
        ],
      },
      problem: {
        say: [
          ["chef", "I asked him that. He showed me a slide with the word 'agentic' on it eleven times.", "flat"],
          ["chef", "As far as I can tell, the problem is that people get hungry. We solved that with a pot."],
        ],
      },
      pilot: {
        say: [
          ["stage", "A small, earnest robot rolls onto the counter and assembles one bowl with enormous care."],
          ["chef", "Forty minutes. Perfect noodles. It has asked me three times if I'm satisfied with the outcome."],
          ["chef", "I'm keeping him for the dishes. He seems to need the reassurance.", "smile"],
        ],
        do: "robot",
      },
      replace: {
        say: [
          ["stage", "The chef hangs a hand-lettered TEMPORARY OUTAGE sign from the beam."],
          ["chef", "The new kitchen arrives in Q3. Until then we have a roadmap and no soup.", "flat"],
          ["chef", "Your bowl is from the old kitchen. Don't tell the consultant."],
        ],
        do: "outage",
      },
      cat: {
        say: [
          ["stage", "The chef looks at the cat. The cat opens one eye."],
          ["cat", "mrow"],
          ["chef", "He says he's already the autonomous agent in this kitchen, and look how that's going.", "cat"],
        ],
      },
    },
  },
  {
    id: "kitchen-acquisition",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "A company wants to acquire the shop and turn it into a subscription platform."],
          ["chef", "They brought a deck. Slide two was a photo of this shop, with my pot circled.", "flat"],
        ],
        ask: [
          { say: "Absolutely not.", to: "no", tone: "content" },
          { say: "Depends on the valuation.", to: "valuation", tone: "ambitious" },
          { say: "Only if the cat gets equity.", to: "equity", tone: "playful" },
          { say: "Introduce Noodles-as-a-Service.", to: "naas", tone: "absurd" },
        ],
      },
      no: {
        say: [
          ["chef", "That's what I told them. They said they'd circle back.", "nod"],
          ["chef", "Nobody has ever come back from a circle."],
        ],
      },
      valuation: {
        say: [
          ["chef", "They offered a number. Then they explained it, and it got smaller with every slide.", "think"],
          ["chef", "By the end it was in 'subscriber equivalents'. I don't know what those are. I suspect they don't either."],
        ],
      },
      equity: {
        say: [
          ["chef", "I put it to them. Then I put it to him."],
          ["stage", "The cat rolls over and presents the acquirers with his back."],
          ["chef", "The cat has rejected the acquisition. Apparently, he values operational independence.", "cat"],
        ],
      },
      naas: {
        say: [
          ["chef", "Monthly broth. Noodles billed per strand. The egg is a premium add-on.", "flat"],
          ["chef", "Cancel anytime, by calling a number that rings inside this pot."],
        ],
      },
    },
  },
  {
    id: "kitchen-sentient-broth",
    kind: "dilemma",
    theme: "absurd",
    start: "open",
    nodes: {
      open: {
        say: [
          ["stage", "The broth bubbles in a way that is almost a question."],
          ["chef", ["The broth has become sentient. It wants to know its purpose. I said I'd ask around.", "The broth is self-aware now. It wants to know what it's for. Any ideas?"], "think"],
        ],
        ask: [
          { say: "To nourish humanity.", to: "nourish" },
          { say: "To maximize shareholder value.", to: "shareholders", tone: "absurd" },
          { say: "It should decide for itself.", to: "itself", tone: "open" },
          { say: "Please turn off the stove.", to: "off" },
        ],
      },
      nourish: {
        say: [
          ["chef", "I told it. It went quiet."],
          ["stage", "The broth simmers a little more evenly than before."],
          ["chef", "Being useful to one hungry person at a time. I've had worse purposes.", "smile"],
        ],
      },
      shareholders: {
        say: [
          ["stage", "The broth glows faintly violet and, very slightly, goes up in price."],
          ["chef", "It's asking for a board seat.", "stare"],
          ["chef", "No."],
        ],
        do: "glow",
      },
      itself: {
        say: [
          ["chef", "I passed that on."],
          ["stage", "The broth simmers for a long time."],
          ["chef", "It has decided its purpose is to simmer. I can't argue. I decided the same thing.", "shrug"],
        ],
      },
      off: {
        say: [
          ["chef", "Reasonable.", "nod"],
          ["stage", "The chef turns the flame down to almost nothing. The broth settles into silence."],
          ["chef", "Not every question needs an answer tonight. Some just need lower heat."],
        ],
      },
    },
  },
  {
    id: "kitchen-cat-review",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["It's the cat's annual performance review. I need a metric.", "Performance review season. The cat is first. I need something to measure."], "think"],
          ["stage", "The cat is asleep on the stool."],
        ],
        ask: [
          { say: "Number of mice caught.", to: "mice" },
          { say: "Customer satisfaction.", to: "csat" },
          { say: "Hours spent sleeping.", to: "sleep", tone: "playful" },
          { say: "Perhaps the cat doesn't need a performance review.", to: "none", tone: "disagree" },
        ],
      },
      mice: {
        say: [
          ["chef", "Zero. We have no mice. He'd call that a leading indicator."],
          ["chef", "Hard to argue with. Easy to argue with, actually. He just won't."],
        ],
        next: "asleep",
      },
      csat: {
        say: [
          ["chef", "Customers give him five stars. He rates customers on a scale I'm not allowed to see."],
          ["stage", "The cat, still asleep, purrs very slightly."],
        ],
        next: "asleep",
      },
      sleep: {
        say: [
          ["chef", "Fourteen hours today. Exceeds expectations.", "nod"],
          ["chef", "Whether sleeping was the job is a question for the next cycle.", "think"],
        ],
        next: "asleep",
      },
      asleep: {
        say: [
          ["stage", "The chef waits. The cat does not wake up."],
          ["chef", "Interesting. He appears unaffected by our evaluation framework.", "cat"],
        ],
      },
      none: {
        say: [
          ["chef", "Of course he doesn't. I don't know why I printed the form.", "shrug"],
          ["stage", "The chef folds the review form into a small paper boat and sets it beside the sleeping cat."],
          ["chef", "There. Feedback delivered. Very constructive."],
        ],
      },
    },
  },
  {
    id: "kitchen-custom-framework",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "A customer wants a custom noodle framework. Pluggable toppings. Config-driven broth."],
          ["chef", "He said 'YAML' with a straight face.", "stare"],
        ],
        ask: [
          { say: "What do they actually want to eat?", to: "want", tone: "open" },
          { say: "Build it. How hard can it be?", to: "build", tone: "ambitious" },
          { say: "Point them to the menu. It's stable.", to: "menu" },
          { say: "Make every noodle its own microservice.", to: "micro", tone: "absurd" },
        ],
      },
      want: {
        say: [
          ["chef", "I asked. Pork broth, extra egg."],
          ["stage", "The chef makes exactly that. It takes three minutes."],
          ["chef", "Most frameworks are a bowl of noodles with a very long introduction."],
        ],
      },
      build: {
        say: [
          ["chef", "That sentence has started more lost weekends than any other.", "flat"],
          ["chef", "Version one ships tonight. Version two is a rewrite of version one. Version three is me, here, cooking."],
        ],
        recall: {
          if: "side-projects",
          say: [
            ["chef", "You already told me about your side projects. Isa pa? Hindi ka pa nadadala?", "brow"],
            ["chef", "I'll tell him it's on the roadmap. Very far down. Below 'learn to make bread'."],
          ],
        },
      },
      menu: {
        say: [
          ["chef", "Seven dishes. No plugins. Nothing has been deprecated since the day I opened.", "nod"],
          ["chef", "He left. He'll be back when his framework needs dinner."],
        ],
      },
      micro: {
        say: [
          ["stage", "An enormous architecture diagram unrolls down the counter. Every noodle has its own box."],
          ["chef", "Each noodle independently deployable. Each one on its own on-call rotation."],
          ["chef", "A bowl now takes four hours. But it's beautifully decoupled.", "flat"],
        ],
        do: "diagram",
      },
    },
  },
  {
    id: "kitchen-no-eggs",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["stage", "The chef opens the egg tray. He closes it. He opens it again."],
          ["chef", ["We're out of eggs. Everyone tonight is expecting an egg.", "Ubos na ang itlog. And everyone tonight wants an egg."], "sigh"],
        ],
        ask: [
          { say: "Borrow some from the sari-sari store.", to: "tita", tone: "open" },
          { say: "Tell people honestly. No eggs tonight.", to: "honest" },
          { say: "Implement eventual eggs.", to: "eventual", tone: "absurd" },
          { say: "Just give everyone more noodles.", to: "more", tone: "more" },
        ],
      },
      tita: {
        say: [
          ["chef", "Good idea. Si Tita, laging may itlog. Laging may chismis din.", "smile"],
          ["chef", "Six eggs, a full update on the street, and a reminder that I still owe her from last week."],
        ],
      },
      honest: {
        say: [
          ["chef", "Honest. Unpopular. Correct.", "nod"],
          ["chef", "People take 'no eggs' better than 'eggs coming soon'. I learned that from roadmaps."],
        ],
      },
      eventual: {
        say: [
          ["chef", "The eggs will arrive. We make no promises about when, or in whose bowl."],
          ["chef", "Some customers will get two. One will get the idea of an egg.", "shrug"],
        ],
      },
      more: {
        say: [
          ["stage", "The chef sets another bowl in front of you. There is no egg in it. There are a great many noodles."],
          ["chef", "Nobody asks about the egg when there's a second bowl."],
        ],
        do: "refill",
      },
    },
  },
  {
    id: "kitchen-cat-promotion",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["The cat has requested a promotion.", "The cat would like to discuss his career progression."], "cat"],
          ["chef", "He made the request by sitting on the cutting board until I noticed."],
        ],
        ask: [
          { say: "What would the new role involve?", to: "role", tone: "open" },
          { say: "Give him the hat.", to: "hat", tone: "agree" },
          { say: "Only after a performance review.", to: "review" },
          { say: "Make him Chief Cat Officer and go public.", to: "ipo", tone: "absurd" },
        ],
      },
      role: {
        say: [
          ["chef", "Same job. A better stool. The word 'Principal' somewhere in the title.", "think"],
          ["chef", "That's most promotions, to be fair."],
        ],
      },
      hat: {
        say: [
          ["stage", "The chef places a tiny chef's hat on the cat. The cat accepts it as if it were overdue."],
          ["chef", "Head Chef. I report to him now. Nothing has changed except my tone.", "cat"],
        ],
        do: "catHat",
      },
      review: {
        say: [
          ["chef", "We tried that. He slept through it.", "flat"],
          ["chef", "Then he slept through the appeal. Then the appeal was approved, somehow."],
        ],
      },
      ipo: {
        say: [
          ["chef", "Chief Cat Officer.", "stare"],
          ["stage", "The cat yawns. The chef chooses to treat it as a keynote."],
          ["chef", "Shares are now available. One sardine each. No dividends, ever."],
        ],
      },
    },
  },
  {
    id: "kitchen-roadmap",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "A consultant left us a kitchen transformation roadmap. Ninety slides.", "flat"],
          ["chef", "What do I do with it?"],
        ],
        ask: [
          { say: "Read the last slide. That's the ask.", to: "last" },
          { say: "Find what changes for the customer.", to: "customer", tone: "open" },
          { say: "Unroll the whole thing.", to: "unroll", tone: "playful" },
          { say: "Use it to light the stove.", to: "stove", tone: "absurd" },
        ],
      },
      last: {
        say: [
          ["chef", "Slide ninety. 'Phase Two: Discovery.'", "stare"],
          ["chef", "Eighty-nine slides to discover that we need to discover."],
        ],
      },
      customer: {
        say: [
          ["chef", "Found it. Slide fifty-two: 'Customer experience: unchanged.'", "brow"],
          ["chef", "So it transforms everything except the soup. The only part anyone eats."],
        ],
      },
      unroll: {
        say: [
          ["stage", "An enormous architecture diagram unrolls down the counter and keeps going, onto the floor."],
          ["chef", "There's a box called 'Noodle Excellence Office'. It reports to 'Broth Governance'."],
          ["chef", "Nothing reports to the pot. The pot is doing fine.", "shrug"],
        ],
        do: "diagram",
      },
      stove: {
        say: [
          ["stage", "The chef holds the roadmap to the flame. It catches, briefly."],
          ["chef", "Forty seconds of heat. Most productive part of the engagement.", "flat"],
        ],
      },
    },
  },
  {
    id: "kitchen-chopsticks",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["I've been thinking about the chopsticks. If one breaks, dinner is down.", "If one chopstick snaps, the whole meal goes down with it."], "think"],
          ["chef", "Do we need high availability?"],
        ],
        recall: {
          if: "kubernetes",
          say: [
            ["chef", "You've already put Kubernetes in my kitchen once tonight. I'm asking anyway.", "flat"],
            ["chef", "If one chopstick breaks, dinner is down. Do we need high availability?"],
          ],
        },
        ask: [
          { say: "Keep a spare pair in the drawer.", to: "spare", tone: "agree" },
          { say: "Offer a spoon as a fallback.", to: "spoon" },
          { say: "Run them on Kubernetes.", to: "k8s", tone: "absurd", sets: "kubernetes" },
          { say: "Eat with your hands. No dependencies.", to: "hands", tone: "playful" },
        ],
      },
      spare: {
        say: [
          ["chef", "A spare pair. Cheap, boring, done.", "nod"],
          ["chef", "Most of high availability is a drawer somebody remembered to fill."],
        ],
      },
      spoon: {
        say: [
          ["chef", "Graceful degradation. The meal continues, with slightly less dignity."],
          ["stage", "The chef sets a spoon beside every bowl, just in case."],
        ],
      },
      k8s: {
        say: [
          ["stage", "A tiny server rack appears beside the pot. Each chopstick gets its own blinking light."],
          ["chef", "Three replicas per stick. A load balancer decides which one you get."],
          ["chef", "Lifting a noodle now requires a quorum.", "flat"],
        ],
        do: "rack",
      },
      hands: {
        say: [
          ["chef", "Very resilient. Very hot.", "brow"],
          ["chef", "Wait for it to cool. That's the entire incident response."],
        ],
      },
    },
  },
  {
    id: "kitchen-one-star-api",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "We got a one-star review. It says, in full: 'No API.'", "flat"],
          ["chef", "How should we respond?"],
        ],
        ask: [
          { say: "Thank them and move on.", to: "thanks", tone: "agree" },
          { say: "Ask what they wanted to automate.", to: "automate", tone: "open" },
          { say: "Build it. GET /noodles.", to: "rest", tone: "playful" },
          { say: "Leave a one-star review of their review.", to: "counter", tone: "absurd" },
        ],
      },
      thanks: {
        say: [
          ["chef", "Done. 'Thank you for your feedback. Soup remains available in person.'", "nod"],
        ],
      },
      automate: {
        say: [
          ["chef", "I asked. They wanted noodles in bed at two in the morning without speaking to anyone."],
          ["chef", "That's not an API. That's a feeling. I have it too, sometimes.", "think"],
        ],
      },
      rest: {
        say: [
          ["chef", "GET /noodles returns noodles. POST /noodles also returns noodles. DELETE /noodles means I eat them."],
          ["chef", "Rate limit: one bowl per stomach. Retries are frowned upon but allowed."],
        ],
      },
      counter: {
        say: [
          ["chef", "One star. 'Reviewer did not finish the broth.'", "flat"],
          ["stage", "The chef reads it twice, deletes it, and stirs the pot instead."],
          ["chef", "Writing it was enough."],
        ],
      },
    },
  },
  {
    id: "kitchen-dashboard",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["Someone suggested a real-time noodle-tracking dashboard. Should we?", "A customer thinks we need a dashboard. Real-time. For the noodles."], "think"],
        ],
        ask: [
          { say: "What decision would it help you make?", to: "decision", tone: "open" },
          { say: "Sure. One small screen.", to: "small", tone: "agree" },
          { say: "Track every strand, in real time.", to: "strand", tone: "absurd" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      decision: {
        say: [
          ["stage", "The chef thinks about it for an uncomfortably long time."],
          ["chef", "None. I'd look at it, and then I'd cook the noodles. Which I do now, without looking at anything.", "shrug"],
        ],
      },
      small: {
        say: [
          ["stage", "A little noodle-tracking dashboard appears on a stand. One graph. It goes up when someone eats."],
          ["chef", "It's going up right now. Look at that.", "smile"],
        ],
        do: "dashboard",
      },
      strand: {
        say: [
          ["stage", "The chef lifts a single noodle and studies it, as if waiting for telemetry."],
          ["chef", "Noodle four thousand one hundred and twelve is... fine. I think. It isn't saying."],
          ["chef", "We'd need an observability team. For soup.", "flat"],
        ],
      },
      else: { say: [["chef", "Gladly. Dashboards are a conversation that never ends.", "nod"]] },
    },
  },
  {
    id: "kitchen-rival",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["stage", "Across the street, a new lantern flickers on."],
          ["chef", ["Someone opened another noodle shop across the street.", "We have a competitor. Right there. Across the street."], "brow"],
        ],
        do: "rival",
        ask: [
          { say: "Go say hello. Bring broth.", to: "hello", tone: "open" },
          { say: "Lower the prices.", to: "price", tone: "ambitious" },
          { say: "Pivot. Aggregate their noodles, take 30%.", to: "platform", tone: "absurd" },
          { say: "Honestly? There's room for two.", to: "room", tone: "content" },
        ],
      },
      hello: {
        say: [
          ["chef", "Neighbours. Good idea.", "nod"],
          ["chef", "If their broth is better, I'll learn something. If it's worse, I'll bring them more broth."],
        ],
      },
      price: {
        say: [
          ["chef", "They drop a peso, I drop a peso. In a month we're both paying people to eat.", "flat"],
          ["chef", "A wonderful time for customers. Terrible for the cat's sardine budget."],
        ],
      },
      platform: {
        say: [
          ["chef", "So I stop making noodles and take a cut of theirs.", "stare"],
          ["chef", "Congratulations. I am a delivery app. I have never felt further from soup."],
        ],
      },
      room: {
        say: [
          ["chef", "There is. Hungry people are not a scarce resource at this hour."],
          ["chef", "Besides, the cat will eat at both. He has always been multi-tenant.", "cat"],
        ],
      },
    },
  },
  {
    id: "kitchen-forbidden-order",
    kind: "dilemma",
    theme: "absurd",
    weight: 0.5,
    start: "open",
    nodes: {
      open: {
        say: [
          ["stage", "The chef leans over the counter and lowers his voice."],
          ["chef", "A customer in a long coat just ordered Forbidden Broth. Didn't say anything else. Do I make it?", "think"],
        ],
        ask: [
          { say: "Ask them why they want it.", to: "why", tone: "open" },
          { say: "Serve the regular broth instead.", to: "regular" },
          { say: "Make it. Everyone deserves forbidden broth.", to: "make", tone: "absurd" },
          { say: "Let's not talk about the broth.", to: "nope", tone: "decline" },
        ],
      },
      why: {
        say: [
          ["chef", "I asked. They said, 'You know why.'", "stare"],
          ["chef", "I don't. That's always the trouble with this broth."],
        ],
      },
      regular: {
        say: [
          ["chef", "I did. They tasted it, nodded once, and paid with a coin from a country I've never heard of.", "think"],
          ["chef", "I'm keeping the coin. It's warm."],
        ],
      },
      make: {
        say: [
          ["stage", "The broth glows faintly violet. Somewhere down the street, a dog stops barking."],
          ["chef", "They drank it, said 'finally', and walked off into the dark."],
          ["chef", "I have questions. I'm not going to ask them.", "flat"],
        ],
        do: "glow",
      },
      nope: { say: [["chef", "Agreed. It can hear its name.", "nod"]] },
    },
  },
  {
    id: "kitchen-management-offer",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "I've been offered a management position. Head of Noodle Operations.", "flat"],
          ["chef", "There would be a lanyard. What do you think?"],
        ],
        ask: [
          { say: "What would you stop doing?", to: "stop", tone: "open" },
          { say: "Take it. You'd be good at it.", to: "take", tone: "agree" },
          { say: "Only if you can ban meetings.", to: "ban", tone: "playful" },
          { say: "Decline it. Celebrate with more noodles.", to: "more", tone: "more" },
        ],
      },
      stop: {
        say: [
          ["chef", "Cooking, mostly. I'd have a calendar instead of a pot.", "think"],
          ["chef", "I asked what I'd start doing instead. They said 'alignment'. I went back to the broth."],
        ],
      },
      take: {
        say: [
          ["chef", "Maybe. The people who worry they'd be bad at it are usually fine.", "shrug"],
          ["chef", "But I left that job once already. I came here on purpose."],
        ],
      },
      ban: {
        say: [
          ["stage", "The chef walks outside and hangs MEETINGS PERMANENTLY DISCONTINUED on the post."],
          ["chef", "My first and only act as Head of Noodle Operations."],
          ["chef", "I resigned straight after. Very effective tenure.", "smile"],
        ],
        do: "sign",
      },
      more: {
        say: [
          ["stage", "The chef sets another bowl in front of you without a word."],
          ["chef", "Declined. Best decision this shop has made all quarter."],
        ],
        do: "refill",
      },
    },
  },
  {
    id: "kitchen-blockchain-delivery",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["Someone pitched delivering our noodles via blockchain. Every bowl on the ledger.", "A man in a hoodie wants to put our deliveries on a blockchain."], "brow"],
        ],
        ask: [
          { say: "Who actually needs that?", to: "who", tone: "open" },
          { say: "Just keep using the rider.", to: "rider", tone: "agree" },
          { say: "Mint each noodle as a token.", to: "token", tone: "absurd" },
          { say: "Have the cat confirm every block.", to: "cat", tone: "playful" },
        ],
      },
      who: {
        say: [
          ["chef", "Nobody. The rider needs a dry jacket and somewhere to park.", "shrug"],
          ["chef", "The only contract that matters: 'Pagdating, mainit pa.'"],
        ],
      },
      rider: {
        say: [
          ["chef", "He knows every shortcut and every dog on every street.", "nod"],
          ["chef", "Consensus mechanism: he texts 'andito na po', and it's true."],
        ],
      },
      token: {
        say: [
          ["chef", "Done. You now own noodle number four-one-seven.", "stare"],
          ["chef", "Ownership is recorded forever. The noodle lasted forty seconds."],
        ],
      },
      cat: {
        say: [
          ["stage", "The chef holds a receipt up to the sleeping cat. Nothing happens for a long time."],
          ["chef", "Proof of Nap. One transaction confirmed every fourteen hours.", "cat"],
        ],
      },
    },
  },
  {
    id: "kitchen-monetise-silence",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "A customer suggested we monetise the silence. Charge for the quiet hours.", "think"],
          ["chef", "He said it's our most underused asset."],
        ],
        ask: [
          { say: "Some things should just stay free.", to: "free", tone: "content" },
          { say: "How would you even measure it?", to: "measure", tone: "open" },
          { say: "Premium tier. Extra silence.", to: "premium", tone: "absurd" },
          { say: "I think I'll just sit here.", to: "sit", tone: "decline" },
        ],
      },
      free: {
        say: [["chef", "Agreed. Like the rain, and the cat's opinions.", "smile"]],
      },
      measure: {
        say: [
          ["chef", "Per minute, I suppose."],
          ["stage", "The chef stands perfectly still. Nobody says anything for a while."],
          ["chef", "That one's on the house."],
        ],
      },
      premium: {
        say: [
          ["chef", "Free tier: occasional slurping. Premium: I stop humming.", "flat"],
          ["chef", "Enterprise: the cat stops purring. We can't actually offer Enterprise."],
        ],
      },
      sit: { say: [["chef", "Good. No charge.", "nod"]] },
    },
  },
  {
    id: "kitchen-chef-break",
    kind: "dilemma",
    theme: "kitchen",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["Nobody's ordered in ten minutes. Should I take a break and eat my own noodles?", "Quiet stretch. Should the chef eat his own noodles for once?"], "think"],
        ],
        ask: [
          { say: "Yes. Sit down and eat.", to: "eat", tone: "agree" },
          { say: "Kumain ka na ba?", to: "kumain", tone: "open" },
          { say: "First, a retro on why you skipped lunch.", to: "retro", tone: "absurd" },
          { say: "After one more bowl for me.", to: "more", tone: "more" },
        ],
      },
      eat: {
        say: [
          ["stage", "The chef sets down a bowl of his own, pulls up the stool behind the counter, and eats."],
          ["chef", "Hm. It's good. I should come here more often.", "smile"],
        ],
        do: "chefBowl",
      },
      kumain: {
        say: [
          ["chef", "Hindi pa nga.", "brow"],
          ["stage", "He thinks about it, then eats one noodle straight off the ladle, standing up."],
          ["chef", "Chef's privilege. Huwag mong gagayahin."],
        ],
      },
      retro: {
        say: [
          ["chef", "Root cause: there was soup, so I assumed I'd have some later.", "flat"],
          ["chef", "Action item: eat. Owner: me. Due: already overdue."],
        ],
      },
      more: {
        say: [
          ["stage", "The chef sets another bowl in front of you."],
          ["chef", "Customer first. Then the chef. Then the cat, who will try to go before both of us."],
        ],
        do: "refill",
      },
    },
  },
  {
    id: "kitchen-egg-moon",
    kind: "dilemma",
    theme: "absurd",
    sky: ["clear"],
    start: "open",
    nodes: {
      open: {
        say: [
          ["stage", "The moon over the street looks, suspiciously, like an egg."],
          ["chef", ["The moon looks like an egg tonight. What do we do about it?", "Tingnan mo yung buwan. Parang itlog. What do we do about it?"], "think"],
        ],
        do: "eggMoon",
        ask: [
          { say: "Nothing. It's just the moon.", to: "nothing", tone: "disagree" },
          { say: "Put it on the menu.", to: "menu", tone: "absurd" },
          { say: "Ask the cat what he sees.", to: "cat", tone: "playful" },
          { say: "Too many eggs tonight. Something else?", to: "else", tone: "redirect" },
        ],
      },
      nothing: {
        say: [
          ["chef", "You're probably right.", "nod"],
          ["stage", "He looks up again."],
          ["chef", "I'm keeping an eye on it.", "stare"],
        ],
      },
      menu: {
        say: [
          ["chef", "Moon egg. Seasonal. Available roughly once a month, depending on the clouds."],
          ["chef", "Market price. The market is the sky.", "shrug"],
        ],
      },
      cat: {
        say: [
          ["stage", "The cat looks up at the moon for a long time."],
          ["cat", "mew"],
          ["chef", "He sees breakfast. He always sees breakfast.", "cat"],
        ],
      },
      else: { say: [["chef", "Fair. It's been an egg-heavy evening.", "nod"]] },
    },
  },
  {
    id: "kitchen-eternal-broth",
    kind: "dilemma",
    theme: "absurd",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "This broth has been simmering without a break for twenty years."],
          ["chef", "Someone wants me to restart it to apply an update. Thoughts?", "think"],
        ],
        ask: [
          { say: "If it isn't broken, don't restart it.", to: "keep", tone: "agree" },
          { say: "What's in the update?", to: "update", tone: "open" },
          { say: "Restart it. Get it over with.", to: "restart", tone: "ambitious" },
          { say: "Put the broth on Kubernetes.", to: "k8s", tone: "absurd", sets: "kubernetes" },
        ],
      },
      keep: {
        say: [
          ["chef", "That's my position. Twenty years of uptime. Nobody fully understands what's in it, including me.", "nod"],
          ["chef", "It's the most senior thing in this kitchen. You don't restart seniority."],
        ],
      },
      update: {
        say: [
          ["chef", "Less salt. A new spoon. And 'performance improvements'.", "brow"],
          ["chef", "The changelog is longer than the recipe. I'll read it tomorrow. I won't."],
        ],
      },
      restart: {
        say: [
          ["stage", "The chef turns off the flame. A TEMPORARY OUTAGE sign is already hanging from the beam, as if it knew."],
          ["chef", "Cold start. Six hours to boil, maybe a week before it tastes like itself.", "sigh"],
          ["chef", "Your bowl came out before the restart. Lucky timing."],
        ],
        do: "outage",
      },
      k8s: {
        say: [
          ["chef", "It's already in a container. It's called a pot.", "flat"],
          ["stage", "A tiny server rack appears beside the pot anyway. The broth ignores it."],
          ["chef", "The broth is older than the entire ecosystem. It's not impressed."],
        ],
        do: "rack",
      },
    },
  },
];
