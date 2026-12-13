import type { Scenario } from "../types";

/**
 * Work: meetings, incidents and the people in charge. The chef did twenty
 * years of this before the noodles; he has opinions, and fewer answers than
 * he'd like.
 */
export const WORK: Scenario[] = [
  // ——— meetings ———
  {
    id: "work-standup",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["Someone once suggested we introduce a daily standup here.", "A customer once asked when our daily standup was."]],
          ["chef", "We serve noodles. Most people are already sitting.", "flat"],
          ["chef", "How long do yours run?", "brow"],
        ],
        recall: {
          if: "meeting",
          say: [
            ["chef", "You had a meeting today, you said. Let me guess. It was called a standup.", "brow"],
            ["chef", "How long do they usually run?"],
          ],
        },
        ask: [
          { say: "Fifteen minutes. As advertised.", to: "short", tone: "content" },
          { say: "About an hour, usually.", to: "hour", tone: "frustrated" },
          { say: "We sit down for ours.", to: "sit", tone: "playful" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      short: {
        say: [
          ["chef", "Fifteen minutes, on time. Protect that.", "nod"],
          ["chef", "Somebody will try to add a 'quick demo'. It's never quick, and it's rarely a demo."],
        ],
      },
      hour: {
        say: [
          ["chef", "An hour on your feet every morning. That's a lot of the day gone before the day."],
          ["chef", "At that length it isn't a standup. It's a vigil with a ticket board.", "flat"],
          ["chef", "What do people actually say in it?", "brow"],
        ],
        ask: [
          { say: "'No blockers.' Twelve times.", to: "blockers", tone: "playful" },
          { say: "Mostly one person talks.", to: "one" },
          { say: "I'd rather not relive it.", to: "relive", tone: "decline" },
        ],
      },
      blockers: {
        say: [["chef", "Twelve people with no blockers, and the work still doesn't move. Physics has no word for that.", "think"]],
      },
      one: {
        say: [
          ["chef", "There's always one. In my day, it was me.", "sigh"],
          ["chef", "I'm making it up to the world one bowl at a time. Slow repayment schedule."],
        ],
      },
      relive: { say: [["chef", "Fair. Once a day is plenty.", "nod"]] },
      sit: {
        say: [
          ["stage", "The chef considers your stool. Then the cat, who is lying flat on the warm end of the counter."],
          ["chef", "Then the cat has been running the most advanced standup in the industry for years.", "cat"],
          ["cat", "prrt"],
        ],
      },
      else: { say: [["chef", "Gladly. Standups aren't dinner conversation."]] },
    },
  },
  {
    id: "work-fewer-meetings",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "I got a calendar invite yesterday. For the shop. 'Quick sync.'", "flat"],
          ["chef", ["There's no calendar here. Just a clock and a cat. How was your day?", "We don't have a calendar. We have a clock and a cat. What was your day like?"]],
        ],
        ask: [
          { say: "A meeting about having fewer meetings.", to: "fewer", tone: "frustrated", sets: "meeting" },
          { say: "Honestly? A good day.", to: "good", tone: "content", sets: "good-day" },
          { say: "I just came for noodles.", to: "noodles", tone: "decline" },
        ],
      },
      fewer: {
        say: [
          ["chef", "Those wear you out. Everyone agrees, and somehow that's the problem."],
          ["chef", "What did they decide?", "brow"],
        ],
        ask: [
          { say: "To form a working group.", to: "group" },
          { say: "No-meeting Wednesdays.", to: "wednesday" },
          { say: "Someone should just put up a sign.", to: "sign", tone: "playful" },
          { say: "I'd rather not talk about it.", to: "drop", tone: "decline" },
        ],
      },
      group: {
        say: [
          ["chef", "A working group to reduce meetings. Which meets weekly, I assume.", "stare"],
          ["stage", "The chef stirs the broth very slowly, the way one stirs something beyond saving."],
        ],
      },
      wednesday: { say: [["chef", "Ah. Wednesday. Where all the meetings go to wait for Thursday.", "flat"]] },
      sign: {
        say: [
          ["chef", "Somebody did."],
          ["stage", "A hand-painted sign goes up on the post: MEETINGS PERMANENTLY DISCONTINUED."],
          ["chef", "Best governance I ever wrote. One sentence. No exceptions. No follow-up sync.", "smile"],
        ],
        do: "sign",
      },
      drop: { say: [["chef", "Of course. No minutes will be taken.", "nod"]] },
      good: { say: [["chef", "Good. Say no more, in case someone books a retro about it.", "smile"]] },
      noodles: { say: [["chef", "The best agenda there is.", "nod"]] },
    },
  },
  {
    id: "work-committee",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "The lamp above the counter flickered last month."],
          ["chef", "A customer from a very large company offered to form a committee about it."],
          ["chef", "How long do you think the fix took?", "think"],
        ],
        ask: [
          { say: "An afternoon.", to: "afternoon" },
          { say: "Six months and a vendor.", to: "vendor", tone: "playful" },
          { say: "Did they ever fix it?", to: "fixed" },
          { say: "More noodles, please.", to: "more", tone: "more" },
        ],
      },
      afternoon: {
        say: [
          ["chef", "For me, yes. I changed the bulb."],
          ["chef", "The committee is still meeting. Last week they asked me for requirements.", "flat"],
        ],
      },
      vendor: {
        say: [
          ["chef", "Close. The vendor's lamp needs a subscription and a mobile app."],
          ["chef", "I said no. The minutes list me as 'a stakeholder with concerns'.", "stare"],
        ],
      },
      fixed: {
        say: [
          ["chef", "They produced a document. 'Illumination Strategy, Phase One.'"],
          ["chef", "I read it by the light of the new bulb.", "smile"],
        ],
      },
      more: {
        say: [
          ["stage", "The chef fills the bowl again without a word."],
          ["chef", "No committee required.", "nod"],
        ],
        do: "refill",
        sound: "pour",
      },
    },
  },
  {
    id: "work-approvals",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Where you work, how many approvals does it take to change something small?", "How many sign-offs does a small change need, where you work?"], "think"]],
        ask: [
          { say: "One. My lead.", to: "one", tone: "content" },
          { say: "I've honestly lost count.", to: "lost", tone: "frustrated" },
          { say: "Depends who's on holiday.", to: "holiday", tone: "playful" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      one: {
        say: [
          ["chef", "One approval. Treasure that. It's an endangered species.", "nod"],
          ["chef", "Here it's also one. The cat's. He has never once given it.", "cat"],
          ["cat", "…"],
        ],
      },
      lost: {
        say: [
          ["chef", "Losing count of approvals is its own kind of tiring."],
          ["chef", "Does anyone ever actually say no?", "brow"],
        ],
        ask: [
          { say: "Nobody says no. Nobody says yes.", to: "limbo" },
          { say: "Someone always wants one more reviewer.", to: "reviewer" },
          { say: "We spent three weeks aligning.", to: "aligned", tone: "playful" },
          { say: "Let's leave it there.", to: "leave", tone: "decline" },
        ],
      },
      limbo: { say: [["chef", "Then it's working as designed. It's designed to make the change give up on its own.", "flat"]] },
      reviewer: {
        say: [
          ["chef", "There's always one more. At my last job, a reviewer added a reviewer."],
          ["chef", "That reviewer had retired in the spring. We waited for him anyway. Out of respect.", "stare"],
        ],
      },
      aligned: { say: [["chef", "Three weeks of alignment. Everyone pointing the same way. Nobody walking.", "flat"]] },
      leave: { say: [["chef", "Approved.", "smile"]] },
      holiday: {
        say: [
          ["chef", "Ah. The real approval process: whoever's around."],
          ["chef", "Half the important decisions I ever saw were made in August, by whoever didn't go to the beach.", "think"],
        ],
      },
      else: { say: [["chef", "Gladly. No sign-off needed."]] },
    },
  },
  {
    id: "work-buzzwords",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "A customer asked me today if the broth was 'best-in-class'."],
          ["chef", "I said it was in a pot.", "flat"],
          ["chef", "What's the phrase your office can't stop saying?", "brow"],
        ],
        ask: [
          { say: "Circle back.", to: "circle" },
          { say: "Let's take this offline.", to: "offline" },
          { say: "Low-hanging fruit.", to: "fruit" },
          { say: "I'd rather not say it out loud.", to: "aloud", tone: "decline" },
        ],
      },
      circle: {
        say: [
          ["chef", "We circled back so often at my last job, the project became a roundabout."],
          ["chef", "Some of them are still on it. Indicating.", "stare"],
        ],
      },
      offline: { say: [["chef", "Ah, 'offline'. Where decisions go to live on a farm upstate.", "stare"]] },
      fruit: { say: [["chef", "Ten years of low-hanging fruit, and nobody ever planted a tree.", "think"]] },
      aloud: { say: [["chef", "Wise. Words like that can hear you.", "nod"]] },
    },
  },
  {
    id: "work-review",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Review season na naman ba sa inyo? Or just a regular day?", "Performance review season? Or just a regular day?"], "brow"]],
        ask: [
          { say: "Yes. Got mine today.", to: "got" },
          { say: "Just a regular day.", to: "regular", tone: "content" },
          { say: "Do chefs get reviews?", to: "chefs", tone: "playful" },
        ],
      },
      got: {
        say: [["chef", "O, ano'ng sabi?", "brow"]],
        ask: [
          { say: "'Meets expectations.'", to: "meets" },
          { say: "It was good, actually.", to: "good", tone: "content", sets: "good-day" },
          { say: "Graded on things I don't control.", to: "control", tone: "frustrated" },
          { say: "I'd rather not talk about it.", to: "drop", tone: "decline" },
        ],
      },
      meets: {
        say: [
          ["chef", "'Meets expectations.' Kaninong expectations? Walang nakakaalam.", "flat"],
          ["chef", "Parang recipe na 'enough salt' lang ang nakasulat.", "shrug"],
        ],
      },
      good: { say: [["chef", "Good. Tanggapin mo na. Don't read it for hidden meaning; the hidden meaning is usually 'good'.", "smile"]] },
      control: {
        say: [
          ["chef", "Nakakainis talaga 'yan. Being measured on things that aren't yours to move."],
          ["chef", "I used to sort it into two piles. What I did, and what happened to me. Only the first pile was ever mine.", "think"],
        ],
      },
      drop: { say: [["chef", "Sige. Nabasa mo na 'yan nang sapat ngayong araw.", "nod"]] },
      regular: { say: [["chef", "Mas maganda. Nothing to calibrate.", "nod"]] },
      chefs: {
        say: [
          ["chef", "I got one, once. Before all this. It said I 'lacked visibility'."],
          ["chef", "I was in the server room. Walang bintana dun.", "flat"],
        ],
      },
    },
  },
  {
    id: "work-reorg",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "My old company reorganised every spring. Like cherry blossoms, but with spreadsheets."],
          ["chef", "Ever been through one?", "brow"],
        ],
        ask: [
          { say: "We're in one right now.", to: "now", tone: "unsure" },
          { say: "Several. I stopped counting.", to: "several" },
          { say: "No. It's been stable for years.", to: "stable", tone: "content" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      now: {
        say: [
          ["chef", "That's an uneasy place to be. Everyone guessing, nobody saying."],
          ["chef", "What's the strangest part so far?", "think"],
        ],
        ask: [
          { say: "Nobody knows who owns what.", to: "owns" },
          { say: "My new manager is my old manager.", to: "circle", tone: "playful" },
          { say: "I'd rather not get into it.", to: "drop", tone: "decline" },
        ],
      },
      owns: {
        say: [
          ["chef", "Ah. The service everyone uses and nobody owns."],
          ["chef", "It'll page someone eventually. That's how you'll find out who.", "flat"],
        ],
      },
      circle: { say: [["chef", "The org chart came full circle. Keep your old notes. It may come round again.", "stare"]] },
      drop: { say: [["chef", "Of course.", "nod"]] },
      several: { say: [["chef", "Then you know already. Lumilipat lang ang mga kahon. Yung trabaho, nandun pa rin.", "nod"]] },
      stable: { say: [["chef", "Stable. Beautiful word. Don't say it too loudly in a planning meeting.", "smile"]] },
      else: { say: [["chef", "Gladly."]] },
    },
  },
  {
    id: "work-metrics",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [
          ["stage", "A little dashboard appears on a stand beside the pot. One chart. One line. Green."],
          ["chef", "New metric. Bowls served with a smile. Currently one hundred percent."],
          ["chef", "I'm the only one counting. What does your team celebrate?", "brow"],
        ],
        recall: {
          if: "good-day",
          say: [
            ["stage", "A little dashboard appears on a stand beside the pot. Two lines now. Both green."],
            ["chef", "Bowls served with a smile: one hundred percent. Good days reported tonight: one. Yours.", "smile"],
            ["chef", "What does your team usually celebrate?"],
          ],
        },
        do: "dashboard",
        ask: [
          { say: "Lines of code.", to: "lines" },
          { say: "Tickets closed.", to: "tickets" },
          { say: "Shipping things people actually use.", to: "shipping", tone: "content" },
          { say: "We don't really celebrate anything.", to: "nothing", tone: "unsure" },
        ],
      },
      lines: {
        say: [
          ["chef", "More lines, more success. By that logic, the longest soup is the best soup."],
          ["chef", "It isn't. I've made it. Nobody finished it.", "flat"],
        ],
      },
      tickets: { say: [["chef", "I once watched a team close the same ticket three times in one sprint. There was cake every time.", "stare"]] },
      shipping: { say: [["chef", "That's the one worth a cake. Rarer than it should be.", "nod"]] },
      nothing: {
        say: [
          ["chef", "That's a quiet way to work. Things land and nobody looks up."],
          ["stage", "The chef adds a line to the dashboard: 'Customer showed up.' It turns green."],
        ],
      },
    },
  },

  // ——— incidents ———
  {
    id: "work-friday-deploy",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["What day is it? Never mind. Tell me nobody deployed anything this evening.", "Before you sit down: did anyone deploy anything tonight?"], "brow"]],
        ask: [
          { say: "…I did.", to: "me", tone: "playful" },
          { say: "Not me. Someone else did.", to: "someone" },
          { say: "Nobody. We have a freeze.", to: "freeze", tone: "content" },
        ],
      },
      me: {
        say: [
          ["stage", "The chef slowly sets down the ladle.", "stare"],
          ["chef", "Is it still up?", "brow"],
        ],
        ask: [
          { say: "So far.", to: "sofar" },
          { say: "I'm not checking.", to: "checking", tone: "playful" },
          { say: "It's already rolled back.", to: "rolled", sets: "incident" },
          { say: "Let's not jinx it.", to: "jinx", tone: "decline" },
        ],
      },
      sofar: { say: [["chef", "'So far.' The two hardest-working words in engineering.", "flat"]] },
      checking: { say: [["chef", "Good. Things you don't look at are always fine. It's my policy on the fridge.", "nod"]] },
      rolled: {
        say: [
          ["chef", "So you've had the whole week in one evening."],
          ["chef", "Sit. This broth went out at noon and nobody's rolled it back yet."],
        ],
      },
      jinx: { say: [["stage", "The chef puts a finger to his lips and goes back to stirring."]] },
      someone: {
        say: [
          ["chef", "Ah. Then you're not the hero of this story. You're the one who gets paged."],
          ["chef", "Eat now, while it's still someone else's problem."],
        ],
      },
      freeze: { say: [["chef", "A freeze. Civilised. The last time I deployed on a Friday, I learned to make broth. Long story.", "smile"]] },
    },
  },
  {
    id: "work-still-arguing",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Quiet day, or the other kind?", "Was it a quiet day? You can say no."]]],
        ask: [
          { say: "We had an incident.", to: "incident", sets: "incident" },
          { say: "Quiet, thankfully.", to: "quiet", tone: "content" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      incident: {
        say: [["chef", "Ah. Is it over?", "brow"]],
        ask: [
          { say: "Everyone is still arguing about what happened.", to: "arguing", tone: "frustrated" },
          { say: "Still going. I'm on a break.", to: "break", tone: "tired" },
          { say: "It's over. It went well, actually.", to: "well", tone: "content" },
          { say: "I'd rather not think about it.", to: "drop", tone: "decline" },
        ],
      },
      arguing: {
        say: [
          ["chef", "That part often takes longer than the fix."],
          ["chef", "The incident has migrated from the infrastructure to the organization.", "flat"],
          ["chef", "Much harder to roll back, that one."],
        ],
      },
      break: {
        say: [
          ["chef", "Long ones wear you down. Take the whole break."],
          ["stage", "The chef turns the little radio down, as if the incident might hear it."],
        ],
      },
      well: { say: [["chef", "Good. A clean incident is what years of boring work look like from the outside.", "nod"]] },
      drop: { say: [["chef", "Then don't. Nobody in here is on call.", "nod"]] },
      quiet: { say: [["chef", "Quiet. Good. Let's not say it again. It listens.", "brow"]] },
      else: { say: [["chef", "Of course."]] },
    },
  },
  {
    id: "work-same-again",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["What kind of day was it?", "What sort of day did you have?"]]],
        recall: {
          if: "tired",
          say: [
            ["chef", "You said you were tired. Sit as long as you like."],
            ["chef", "Was it the work, or the same work again?", "think"],
          ],
        },
        ask: [
          { say: "I'm tired of fixing the same problems.", to: "same", tone: "tired", sets: "tired" },
          { say: "A good one, actually.", to: "good", tone: "content", sets: "good-day" },
          { say: "Not much to say.", to: "quiet", tone: "decline" },
        ],
      },
      same: {
        say: [
          ["chef", "Repeating the same incident is exhausting."],
          ["chef", "Especially when everyone keeps treating it as a surprise.", "flat"],
          ["chef", "What usually happens after it's fixed?", "think"],
        ],
        ask: [
          { say: "An action item nobody picks up.", to: "action" },
          { say: "A postmortem. Then nothing.", to: "postmortem" },
          { say: "I fix it properly. Quietly.", to: "quietly", tone: "content" },
          { say: "I'd rather leave it at work.", to: "leave", tone: "decline" },
        ],
      },
      action: {
        say: [
          ["chef", "Action items are where incidents go to haunt."],
          ["chef", "You see them in the backlog sometimes, late at night. Nobody approaches them.", "stare"],
        ],
      },
      postmortem: { say: [["chef", "A postmortem with no after. Just the mortem.", "flat"]] },
      quietly: {
        say: [
          ["chef", "Then you're the part of the system nobody drew on the diagram."],
          ["chef", "Every system has one. It never knows. It just thinks it's healthy.", "think"],
        ],
      },
      leave: { say: [["chef", "Good place for it.", "nod"]] },
      good: { say: [["chef", "Good. Write it down somewhere. Nobody keeps evidence of the good days.", "smile"]] },
      quiet: { say: [["chef", "That's fine. The broth isn't much of a talker either."]] },
    },
  },
  {
    id: "work-pager",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["On call ka ba ngayong gabi?", "Are you on call tonight?"], "brow"]],
        ask: [
          { say: "Oo. Tahimik naman so far.", to: "quiet" },
          { say: "Last night. 3 a.m. alert.", to: "alert", tone: "tired", sets: "tired" },
          { say: "Hindi. Finally.", to: "free", tone: "content" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      quiet: {
        say: [
          ["chef", "Huwag mong sabihin nang malakas.", "stare"],
          ["stage", "The chef knocks twice on the wooden counter."],
        ],
        sound: "clink",
      },
      alert: {
        say: [
          ["chef", "Ang hirap magising dahil sa makina. It's its own kind of tired."],
          ["chef", "Alas-tres. Walang matinong nangyayari sa oras na 'yan, maliban sa lugaw."],
          ["chef", "Totoo ba yung alert?", "brow"],
        ],
        ask: [
          { say: "Disk space lang pala.", to: "disk" },
          { say: "Ayos na bago pa ako naka-login.", to: "itself" },
          { say: "Real. Very real.", to: "real" },
          { say: "Ayoko nang balikan.", to: "drop", tone: "decline" },
        ],
      },
      disk: {
        say: [
          ["chef", "Disk space. Palagi na lang disk space.", "sigh"],
          ["chef", "Somewhere a disk is filling up right now, waiting for someone's phone number."],
        ],
      },
      itself: { say: [["chef", "Ang sakit nun. Bumangon ka para sa wala, tapos walang sorry.", "flat"]] },
      real: { say: [["chef", "Then you did the hard part while everyone else slept. Nobody sees that shift.", "nod"]] },
      drop: { say: [["chef", "Sige. Kain ka muna.", "nod"]] },
      free: { say: [["chef", "Then tonight the phone is just a phone. Strange feeling, 'di ba?", "smile"]] },
      else: { say: [["chef", "Sige."]] },
    },
  },
  {
    id: "work-consumer-lag",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Sorry for the wait. The kitchen has consumer lag."],
          ["stage", "The chef points at the cat, asleep on top of the order slips."],
          ["chef", "Do you deal with that sort of thing at work?", "brow"],
        ],
        ask: [
          { say: "Every day.", to: "daily" },
          { say: "Our lag is in the millions.", to: "millions", tone: "absurd" },
          { say: "Just move the cat.", to: "cat", tone: "playful" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      daily: { say: [["chef", "Then you know. Somewhere, a consumer is still processing your Monday.", "nod"]] },
      millions: { say: [["chef", "Millions. At that point it isn't lag. It's an archive with ambitions.", "stare"]] },
      cat: {
        say: [
          ["stage", "The chef lifts the cat. The cat becomes liquid and stays exactly where it is."],
          ["chef", "Rebalancing failed. He holds the partition lock.", "cat"],
          ["cat", "mrrp"],
        ],
      },
      else: { say: [["chef", "Gladly. Your order's coming. Eventually. In order."]] },
    },
  },
  {
    id: "work-bridge",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Biggest incident call you've ever been on. How many people?", "The worst incident call you've seen. How many people were on it?"], "think"]],
        ask: [
          { say: "About five. It went fine.", to: "five", tone: "content" },
          { say: "Forty. Three were fixing it.", to: "forty", tone: "playful" },
          { say: "Two hundred. Someone shared a slide.", to: "slide", tone: "absurd" },
          { say: "Today's. It's still going.", to: "today", tone: "tired", sets: "incident" },
        ],
      },
      five: { say: [["chef", "Five. The right number. Enough hands, nobody narrating.", "nod"]] },
      forty: {
        say: [
          ["chef", "And thirty-seven asking for an ETA."],
          ["chef", "Every ETA question adds four minutes. I measured it once. It was the only thing I fixed that night.", "flat"],
        ],
      },
      slide: {
        say: [
          ["chef", "Let me show you what that call looked like from the outside."],
          ["stage", "A hand-lettered TEMPORARY OUTAGE sign swings down from the beam."],
          ["chef", "Two hundred people. One sign. Same information.", "stare"],
        ],
        do: "outage",
      },
      today: {
        say: [
          ["chef", "Then you've stepped away from a long one. Those take it out of you."],
          ["chef", "Nobody will notice one fewer person on the call. That's the bad news and the good news."],
        ],
      },
    },
  },
  {
    id: "work-root-cause",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Every postmortem I ever read found its root cause."],
          ["chef", "It was usually one level below whoever wrote it.", "flat"],
          ["chef", "What did your last one find?", "think"],
        ],
        ask: [
          { say: "Human error.", to: "human" },
          { say: "One config change nobody reviewed.", to: "config" },
          { say: "We're still looking.", to: "looking", tone: "unsure" },
          { say: "I'd rather not talk about it.", to: "drop", tone: "decline" },
        ],
      },
      human: {
        say: [
          ["chef", "Human error. The root cause that stops the search right where it's comfortable.", "think"],
          ["chef", "I always wanted one more question. Why was the mistake so easy to make? We never had time for that one."],
        ],
      },
      config: { say: [["chef", "Always one line. Nobody takes production down with a thousand-line change. Those get reviewed.", "flat"]] },
      looking: {
        say: [
          ["chef", "Not knowing yet is uncomfortable. Especially when people want a name by tomorrow."],
          ["stage", "A rubber duck turns up on the counter. Nobody saw it arrive."],
          ["chef", "He's sat through more investigations than I have. Never blamed anyone once.", "nod"],
        ],
        do: "duck",
        sound: "squeak",
      },
      drop: { say: [["chef", "Of course. Case closed, for tonight.", "nod"]] },
    },
  },
  {
    id: "work-migration",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "I ran a database migration once. Fourteen hours. The rollback took twenty."],
          ["chef", "Ever had one go sideways?", "brow"],
        ],
        ask: [
          { say: "Today, actually.", to: "today", sets: "incident" },
          { say: "Never. Mine always go fine.", to: "never", tone: "playful" },
          { say: "Did you ever move to the cloud?", to: "cloud", tone: "playful" },
        ],
      },
      today: {
        say: [["chef", "Today. How bad?", "brow"]],
        ask: [
          { say: "We rolled back. Nobody noticed.", to: "secret" },
          { say: "It's half-migrated.", to: "half", tone: "frustrated" },
          { say: "Let's not talk about it.", to: "drop", tone: "decline" },
        ],
      },
      secret: { say: [["chef", "A disaster nobody saw. The finest kind. Don't tell anyone; they'll want a retro.", "smile"]] },
      half: {
        say: [
          ["chef", "Half-migrated is the worst place to be. Not old, not new, and both of them need you."],
          ["chef", "Like a noodle halfway to your mouth. You can't call it eaten. You can't call it dropped.", "think"],
        ],
      },
      drop: { say: [["chef", "Fair. It's had enough attention today.", "nod"]] },
      never: {
        say: [
          ["stage", "The chef looks at you for slightly too long.", "stare"],
          ["chef", "I'll keep a bowl warm anyway. For the one that doesn't."],
        ],
      },
      cloud: {
        say: [
          ["chef", "Once. I migrated the broth to the cloud."],
          ["stage", "An absurd cloud of steam billows out of the pot and fills the shop."],
          ["chef", "There. It's in the cloud now. Nobody can find it, and it's still costing me gas.", "flat"],
        ],
        do: "cloud",
      },
    },
  },

  // ——— leadership ———
  {
    id: "work-mistakes",
    kind: "chat",
    theme: "leadership",
    start: "open",
    nodes: {
      open: {
        say: [["chef", "What happens when someone makes a mistake in your team?", "think"]],
        ask: [
          { say: "We try to understand what happened.", to: "understand" },
          { say: "We hold them accountable.", to: "accountable" },
          { say: "Everyone starts protecting themselves.", to: "protect", tone: "frustrated" },
          { say: "Usually, another meeting happens.", to: "meeting", tone: "playful" },
        ],
      },
      understand: {
        say: [
          ["chef", "That's the hard one. Easy to say. Hard to keep doing when the mistake is expensive."],
          ["chef", "Does it hold when it's a big one?", "brow"],
        ],
        ask: [
          { say: "Mostly.", to: "mostly" },
          { say: "That's exactly when it breaks.", to: "breaks", tone: "unsure" },
          { say: "I'd rather just eat now.", to: "eat", tone: "decline" },
        ],
      },
      mostly: { say: [["chef", "Mostly is honest. Nobody holds it every time.", "nod"]] },
      breaks: {
        say: [
          ["chef", "That's when it gets tested, yes. Anyone can be curious about a small mistake."],
          ["chef", "Still. A place that tries and sometimes fails at it is a different place from one that never tries.", "think"],
        ],
      },
      eat: { say: [["chef", "Good choice.", "nod"]] },
      accountable: {
        say: [
          ["chef", "Depends what that means, doesn't it?", "think"],
          ["chef", "Sometimes it means owning the fix. Sometimes it means finding a name for the slide."],
          ["chef", "Which is it, where you are?"],
        ],
        ask: [
          { say: "Owning it. People step up.", to: "owning", tone: "content" },
          { say: "Finding someone to blame.", to: "blame", tone: "frustrated" },
          { say: "A bit of both, honestly.", to: "both", tone: "unsure" },
          { say: "Let's leave it there.", to: "leave", tone: "decline" },
        ],
      },
      owning: { say: [["chef", "Then it's working. The accountability people volunteer for is the only kind that lasts.", "nod"]] },
      blame: {
        say: [
          ["chef", "That's a hard way to work. It makes people careful in the wrong way."],
          ["chef", "They don't stop making mistakes. They stop making them where anyone can see.", "think"],
        ],
      },
      both: { say: [["chef", "Most places are both. It depends on the day, and on who's watching.", "shrug"]] },
      leave: { say: [["chef", "Fair."]] },
      protect: {
        say: [
          ["chef", "That's a tiring way to work. Half the day goes on cover."],
          ["chef", "Usually it means someone got burned once, long ago, and everyone still remembers the smell.", "think"],
          ["chef", "I don't know how you undo that. Slowly, I think. One mistake at a time that nobody gets punished for."],
        ],
      },
      meeting: {
        say: [
          ["chef", "Of course. Something broke, so let's gather and look at it from forty angles.", "flat"],
          ["chef", "Sometimes that's where the learning happens. More often it's where the calendar does."],
        ],
      },
    },
  },
  {
    id: "work-manager",
    kind: "chat",
    theme: "leadership",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Is tonight about the work, or about the people deciding the work?", "Good team? Or is tonight about the people upstairs?"], "think"]],
        ask: [
          { say: "My manager keeps making terrible decisions.", to: "decisions", tone: "frustrated" },
          { say: "Good team, actually.", to: "good", tone: "content" },
          { say: "I am the people upstairs.", to: "upstairs", tone: "playful" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      decisions: {
        say: [
          ["chef", "That sounds frustrating."],
          ["chef", "Do you think the problem is the decisions themselves, or that nobody can question them?", "think"],
        ],
        ask: [
          { say: "The decisions themselves.", to: "themselves" },
          { say: "That nobody can question them.", to: "question" },
          { say: "Both, honestly.", to: "both", tone: "frustrated" },
          { say: "I'd rather not get into it.", to: "drop", tone: "decline" },
        ],
      },
      themselves: {
        say: [
          ["chef", "Could be. Or they're seeing something from up there that you can't. Or you're seeing something they can't."],
          ["chef", "Hard to tell from the bottom of a bowl. Probably a little of each.", "shrug"],
        ],
      },
      question: {
        say: [
          ["chef", "That's the harder one.", "nod"],
          ["chef", "Bad calls get fixed when someone's allowed to say 'wait'. Without that, they don't go away. They pile up."],
        ],
      },
      both: {
        say: [
          ["chef", "Then that's a mess. I don't have a clever answer for it.", "sigh"],
          ["stage", "The chef puts an extra egg in the bowl, which is not an answer either."],
        ],
      },
      drop: { say: [["chef", "Fair. Eat.", "nod"]] },
      good: { say: [["chef", "Good. Keep it quiet. Someone will notice and try to scale it.", "smile"]] },
      upstairs: {
        say: [
          ["chef", "Ah. Then you get it from above and below, and the stairs are always busy.", "stare"],
          ["chef", "Extra egg."],
        ],
      },
      else: { say: [["chef", "Gladly."]] },
    },
  },
  {
    id: "work-feedback",
    kind: "chat",
    theme: "leadership",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Someone told me today my broth was 'a bit much'."],
          ["chef", "I've been thinking about it for nine hours.", "stare"],
          ["chef", "Which is harder for you: giving feedback, or hearing it?", "think"],
        ],
        ask: [
          { say: "Giving it.", to: "giving" },
          { say: "Hearing it.", to: "hearing" },
          { say: "I get it once a year. In writing.", to: "annual", tone: "playful" },
          { say: "More noodles, please.", to: "more", tone: "more" },
        ],
      },
      giving: {
        say: [
          ["chef", "Giving it is hard because you have to stay afterwards."],
          ["chef", "Rude people say it and leave. Feedback stays and helps clean up.", "nod"],
        ],
      },
      hearing: {
        say: [
          ["chef", "Hearing it is hard. It lands on the part of you that tried."],
          ["chef", "Twenty years of experience, and mostly it taught me how many ways I can be wrong.", "think"],
          ["chef", "He was right, by the way. It was a bit much.", "flat"],
        ],
      },
      annual: { say: [["chef", "Annual feedback. A weather forecast for last year.", "flat"]] },
      more: {
        say: [
          ["stage", "The chef refills the bowl. Slightly less broth than before."],
          ["chef", "Feedback received.", "smile"],
        ],
        do: "refill",
        sound: "pour",
      },
    },
  },
  {
    id: "work-teammate",
    kind: "chat",
    theme: "leadership",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Some of the hardest work on a team isn't in the code."],
          ["chef", "Ever had a teammate going through a rough stretch?", "think"],
        ],
        ask: [
          { say: "Yes. Right now.", to: "now", tone: "unsure" },
          { say: "I was the one, once.", to: "once" },
          { say: "Not that I know of.", to: "unknown" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      now: {
        say: [
          ["chef", "That's hard to watch. Harder to know what to do about."],
          ["chef", "I never found the right thing to say. But people remember who noticed, long after they forget the words.", "think"],
          ["stage", "The chef goes back to the broth, a little slower than before."],
        ],
      },
      once: {
        say: [
          ["chef", "That's not an easy thing to say out loud.", "nod"],
          ["chef", "Someone covered my on-call the year my father was ill. I don't remember one roadmap from that year. I remember him."],
        ],
      },
      unknown: { say: [["chef", "Good. Or quiet. Hard to tell the difference, sometimes.", "think"]] },
      else: { say: [["chef", "Of course."]] },
    },
  },
  {
    id: "work-delegation",
    kind: "chat",
    theme: "leadership",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "I tried delegating once. Gave the cat the night shift."],
          ["cat", "…"],
          ["chef", "Do you find it hard to hand work over?", "brow"],
        ],
        ask: [
          { say: "Yes. It's faster to do it myself.", to: "faster" },
          { say: "No. I trust my team.", to: "trust", tone: "content" },
          { say: "I own the outcome, but not the decisions.", to: "outcome", tone: "frustrated" },
          { say: "I'd rather not talk shop.", to: "shop", tone: "decline" },
        ],
      },
      faster: {
        say: [
          ["chef", "Faster today. I said that for six years."],
          ["chef", "Then I was the only person who could restart the payments system. From a wedding. My own.", "flat"],
        ],
      },
      trust: { say: [["chef", "Lovely. Then you get to sleep. Most people trade that for control and never notice.", "nod"]] },
      outcome: {
        say: [
          ["chef", "That's a hard spot. All the weight, none of the steering."],
          ["chef", "I once ran uptime for a system I wasn't allowed to change. I got very good at apologising. Fluent, really.", "flat"],
        ],
      },
      shop: { say: [["chef", "Fair. The shop's closed for shop talk.", "smile"]] },
    },
  },
  {
    id: "work-pot-watcher",
    kind: "chat",
    theme: "leadership",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "A man came in last week and told me the water wasn't boiling fast enough."],
          ["stage", "The chef nods at the pot, which is boiling at a perfectly ordinary speed."],
          ["chef", "Tinitigan niya. Nag-buntong-hininga pa. Ganun pa rin ang bilis.", "flat"],
          ["chef", "Ever worked with someone like that?", "brow"],
        ],
        ask: [
          { say: "I work for one.", to: "work" },
          { say: "I might be one.", to: "might" },
          { say: "Sometimes pressure helps.", to: "helps", tone: "disagree" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      work: {
        say: [
          ["chef", "Then you know. Sa kanila, mukhang tulong ang pagtitig."],
          ["chef", "Para sa kaldero, init lang 'yan.", "shrug"],
        ],
      },
      might: {
        say: [
          ["chef", "Honest. Lahat tayo, minsan. Lalo na pag mahalaga.", "nod"],
          ["chef", "The pot doesn't mind. People do."],
        ],
      },
      helps: {
        say: [
          ["chef", "Totoo. A deadline has cooked plenty of good things. Including mine.", "nod"],
          ["chef", "It's the constant kind that stops working. Lampas sa kulo, hindi na bibilis. Masusunog lang ang ilalim.", "think"],
        ],
      },
      else: { say: [["chef", "Sige."]] },
    },
  },
];
