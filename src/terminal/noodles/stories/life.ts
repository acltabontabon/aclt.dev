import type { Scenario } from "../types";

/**
 * Life, careers and the occasional thought worth keeping: the chef and the
 * visitor, nothing to do with software unless it comes up. Every question
 * can be declined; no answer is the right one.
 */
export const LIFE: Scenario[] = [
  // ——— career ———
  {
    id: "life-career-upward",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", ["Can I ask you something I never worked out myself?", "Question from the kitchen. No wrong answers, only soup."], "think"],
          ["chef", "Do you think a successful career means always moving upward?"],
        ],
        ask: [
          { say: "Yes. I want to keep progressing.", to: "up", tone: "ambitious" },
          { say: "Maybe. I'm not sure anymore.", to: "unsure", tone: "unsure" },
          { say: "I just want to enjoy what I do.", to: "enjoy", tone: "content" },
          { say: "I want enough money to buy noodles.", to: "noodles", tone: "playful" },
        ],
      },
      up: {
        say: [
          ["chef", "Then up it is. Ambition gets a bad name from people who never had any to spare.", "nod"],
          ["chef", "Somebody has to want the big job. Better it goes to someone who wants the work, not just the title."],
        ],
      },
      unsure: {
        say: [
          ["chef", "Not being sure is a fair place to be. Most people who are sure just haven't been asked lately."],
          ["chef", "I was sure for twenty years. Then one Tuesday I wasn't. Took me a while to stop treating that as a bug.", "shrug"],
        ],
      },
      enjoy: {
        say: [
          ["chef", "That's a career too. It just doesn't come with a new title every two years.", "smile"],
          ["chef", "Not better than climbing. Not worse. Just yours."],
        ],
      },
      noodles: {
        say: [
          ["chef", "Honest. Most career frameworks are that sentence with forty more slides.", "flat"],
          ["chef", "By that measure you're already succeeding. This bowl is fully funded."],
        ],
      },
    },
  },
  {
    id: "life-career-want",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["What do you actually want from your career?", "Strange question for a noodle shop. What do you actually want from your career?"], "think"]],
        ask: [
          { say: "I don't know.", to: "dunno", tone: "unsure" },
          { say: "Money, honestly.", to: "money" },
          { say: "To build something that lasts.", to: "lasts", tone: "ambitious" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      dunno: {
        say: [
          ["chef", "Fair enough. I didn't know I wanted a noodle shop until I stopped wanting a meeting room.", "shrug"],
          ["chef", "Not knowing isn't a problem to solve tonight. It'll keep."],
        ],
      },
      money: {
        say: [
          ["chef", "Respectable. Money buys time, and time buys noodles. It's a very short supply chain.", "nod"],
          ["chef", "Anyone who says it doesn't matter usually already has some."],
        ],
      },
      lasts: {
        say: [
          ["chef", "A good thing to want. Most software lasts either three months or forever, and you don't get to choose which.", "brow"],
          ["chef", "This broth recipe is older than any system I ever shipped. Still in production."],
        ],
      },
      else: { say: [["chef", "Sure. The broth is a much simpler topic.", "nod"]] },
    },
  },
  {
    id: "life-doing-more",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["How was the week? Honestly.", "You've been looking at that bowl like it owes you a status update. How was the week?"]]],
        ask: [
          { say: "I feel like I should be doing more.", to: "more", tone: "unsure" },
          { say: "Tiring. I'm just tired.", to: "tired", tone: "tired", sets: "tired" },
          { say: "Actually, it was a good one.", to: "good", tone: "content", sets: "good-day" },
          { say: "I'd rather just eat.", to: "eat", tone: "decline" },
        ],
      },
      more: {
        say: [
          ["chef", "That feeling follows a lot of people home. It's heavy to carry around."],
          ["chef", "More of what?", "brow"],
        ],
        recall: {
          if: "side-projects",
          say: [
            ["chef", "That feeling follows a lot of people home. It's heavy to carry around."],
            ["chef", "Although. You did mention several side projects earlier. More of what?", "brow"],
          ],
        },
        ask: [
          { say: "More work, I guess.", to: "work" },
          { say: "More than the people around me.", to: "others" },
          { say: "I don't actually know.", to: "dunno", tone: "unsure" },
          { say: "I'd rather not get into it.", to: "drop", tone: "decline" },
        ],
      },
      work: {
        say: [
          ["chef", "Hours are easy to count. I counted mine for years.", "think"],
          ["chef", "The total never once told me anything I wanted to know."],
        ],
      },
      others: {
        say: [
          ["chef", "From the outside, everyone else is doing more. That's mostly because the outside is all you get to see.", "shrug"],
          ["chef", "From the inside, a lot of them are sitting at some counter wondering if they should be doing more."],
          ["stage", "The chef nods at the empty stools, as if they'd agree."],
        ],
      },
      dunno: {
        say: [
          ["chef", "That's honest. 'More' is easy to feel and hard to define."],
          ["chef", "Sometimes we optimise a metric without remembering why we chose it.", "think"],
        ],
      },
      drop: { say: [["chef", "Of course.", "nod"]] },
      tired: {
        say: [
          ["chef", "Then that's the whole report. Tired is reason enough to sit down."],
          ["chef", "Nothing else needs figuring out before the bowl's empty."],
        ],
      },
      good: {
        say: [
          ["chef", "Good. Those don't get written down often enough.", "smile"],
          ["stage", "The chef taps the edge of the pot twice, which is apparently how he celebrates."],
        ],
      },
      eat: { say: [["chef", "The best answer to most questions.", "nod"]] },
    },
  },
  {
    id: "life-stuck",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Ordering the same bowl every time. Some people call that stuck. I call it knowing what you like."],
          ["chef", "Ever feel stuck at work?", "think"],
        ],
        ask: [
          { say: "Yes. Same thing every day.", to: "same", tone: "frustrated" },
          { say: "Not stuck. Just comfortable.", to: "comfy", tone: "content" },
          { say: "I used to love this work. Not so much now.", to: "lost", tone: "tired" },
          { say: "Let's not talk about work.", to: "nowork", tone: "decline" },
        ],
      },
      same: {
        say: [
          ["chef", "Same thing every day wears anyone down. Even soup gets a new garnish now and then."],
          ["chef", "Is it the work that stays the same, or the work that stopped fitting?", "think"],
        ],
        ask: [
          { say: "The work. Nothing changes.", to: "work" },
          { say: "Probably me. I've changed.", to: "me" },
          { say: "Both, honestly.", to: "both", tone: "unsure" },
          { say: "I don't want to dig into it.", to: "nowork", tone: "decline" },
        ],
      },
      work: {
        say: [
          ["chef", "Some places are built not to change. It's what they're for, and it's maddening if you're not.", "nod"],
          ["chef", "I don't know what the answer is. I just know it's not obvious from inside."],
        ],
      },
      me: {
        say: [
          ["chef", "Then the stuck part might just be the old shape not fitting yet. That happens to people who grow.", "smile"],
          ["chef", "Uncomfortable. Not the same as wrong."],
        ],
      },
      both: {
        say: [
          ["chef", "Both is usually the real answer. It's also the one nobody can fix in a single evening."],
          ["stage", "The chef refills your water and doesn't try."],
        ],
      },
      comfy: {
        say: [
          ["chef", "Comfortable gets a bad reputation from people selling courses.", "flat"],
          ["chef", "Stuck is wanting to move and not being able to. Comfortable is not wanting to. Only one of those is a problem."],
        ],
      },
      lost: {
        say: [
          ["chef", "That's a real loss. Nobody holds a farewell lunch for it, but it is one."],
          ["chef", "I loved code once. Then I loved it less. Then I loved soup. Nobody put that on a career ladder.", "shrug"],
          ["chef", "Sometimes it comes back. Sometimes it moves somewhere else. I don't know which yours is."],
        ],
      },
      nowork: { say: [["chef", "Fair. Work has had enough of your day.", "nod"]] },
    },
  },
  {
    id: "life-architect",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["If you could have any job in software for a year, which one?", "Hypothetical. Any job in software, one year. Which?"], "think"]],
        ask: [
          { say: "Architect.", to: "architect", tone: "ambitious" },
          { say: "The person who deletes old code.", to: "delete", tone: "playful" },
          { say: "None. I'd make noodles too.", to: "noodles", tone: "playful" },
          { say: "I'm happy where I am.", to: "happy", tone: "content" },
        ],
      },
      architect: {
        say: [
          ["chef", "Noble. You'll draw boxes for a year and argue about the arrows for ten.", "flat"],
          ["chef", "Do you want the title, or do you want to be the one people ask when it's on fire?", "brow"],
        ],
        ask: [
          { say: "The title, honestly.", to: "title" },
          { say: "To be the one they ask.", to: "asked" },
          { say: "Both?", to: "both" },
        ],
      },
      title: {
        say: [
          ["chef", "Honest. Titles open doors. Some of the doors lead to more meetings, but they do open.", "nod"],
        ],
      },
      asked: {
        say: [
          ["chef", "Then some of the job may already be yours. The title tends to arrive after the work, like a receipt."],
        ],
      },
      both: { say: [["chef", "Both is allowed. Nobody checks.", "smile"]] },
      delete: {
        say: [
          ["chef", "The most underrated role in the industry. Nobody gets promoted for it. Everybody benefits."],
          ["chef", "I once deleted four thousand lines and the system got faster. Best day of my career. Nobody noticed.", "smile"],
        ],
      },
      noodles: {
        say: [
          ["chef", "Don't be fooled. The hours are worse and the cat does no code review.", "stare"],
          ["chef", "Although, to be fair, he approves everything.", "cat"],
          ["cat", "mrrp"],
        ],
      },
      happy: { say: [["chef", "That's rarer than any title I ever had.", "nod"]] },
    },
  },
  {
    id: "life-unnoticed",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["What's something you did this week that nobody noticed?", "Tell me one thing you did this week that nobody saw."]]],
        ask: [
          { say: "Fixed a bug before it became a problem.", to: "bug" },
          { say: "Nobody ever notices what I do.", to: "never", tone: "frustrated" },
          { say: "Nothing comes to mind.", to: "nothing" },
          { say: "I'd rather just eat.", to: "eat", tone: "decline" },
        ],
      },
      bug: {
        say: [
          ["chef", "Prevention has terrible marketing. The incident that never happened never gets a channel.", "nod"],
          ["stage", "The chef slides a second bowl across the counter."],
          ["chef", "I noticed. For what it's worth, which is one bowl."],
        ],
        do: "refill",
      },
      never: {
        say: [
          ["chef", "That wears on a person. Good work vanishing into the floor, week after week."],
          ["chef", "The best plumbing is invisible. Lovely for the building. Lonely for the plumber."],
          ["chef", "I don't have a fix for that. I saw you come in, though. You got the good egg.", "smile"],
        ],
      },
      nothing: {
        say: [
          ["chef", "Then maybe the week was mostly holding things up. Nobody remembers the beams either.", "shrug"],
          ["chef", "The roof stayed on. That's something."],
        ],
      },
      eat: { say: [["chef", "Fair. The noodles noticed you, at least.", "nod"]] },
    },
  },
  {
    id: "life-katrabaho",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["May katrabaho ka bang mahirap kasama?", "Tanong lang. May katrabaho ka bang mahirap pakisamahan?"], "think"]],
        ask: [
          { say: "Meron. Araw-araw.", to: "meron", tone: "frustrated" },
          { say: "Ako yata yun.", to: "ako", tone: "playful" },
          { say: "Wala naman. Okay sila.", to: "okay", tone: "content" },
          { say: "Ayoko munang pag-usapan.", to: "ayoko", tone: "decline" },
        ],
      },
      meron: {
        say: [
          ["chef", "Nakakapagod yan, lalo na kung araw-araw."],
          ["chef", "Hindi ko alam ang buong kwento, kaya hindi ko sasabihing masama siyang tao. Pero pagod ka, at totoo yun."],
          ["chef", "Kain ka muna. Wala siyang hawak sa sabaw mo.", "nod"],
        ],
      },
      ako: {
        say: [
          ["chef", "Aba. May self-awareness. Delikado yan, baka ma-promote ka.", "brow"],
          ["chef", "Lahat naman tayo, sa kwento ng iba, yung mahirap kasama. Ako, sa kwento ng pusa.", "cat"],
          ["cat", "…"],
        ],
      },
      okay: {
        say: [
          ["chef", "Swerte. Bihira yan, parang sabaw na hindi na kailangang dagdagan ng asin.", "smile"],
        ],
      },
      ayoko: { say: [["chef", "Sige. Hindi naman kailangan.", "nod"]] },
    },
  },

  // ——— life ———
  {
    id: "life-quiet-evening",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Big plans tonight?", "What's left of the evening, then? Any plans?"]]],
        recall: {
          if: "incident",
          say: [
            ["chef", "After an incident, the only reasonable plan is no plan.", "nod"],
            ["chef", "Still. Any plans tonight?"],
          ],
        },
        ask: [
          { say: "Nothing. That's the plan.", to: "nothing", tone: "content" },
          { say: "I should answer some work messages.", to: "messages" },
          { say: "Video games until 2 a.m.", to: "games", tone: "playful" },
          { say: "I'm too tired for plans.", to: "tired", tone: "tired", sets: "tired" },
        ],
      },
      nothing: {
        say: [
          ["chef", "The best kind. No dependencies.", "nod"],
          ["stage", "The chef turns the radio down one notch, out of respect."],
        ],
      },
      messages: {
        say: [
          ["chef", "They'll still be messages tomorrow. That's not advice. That's just how messages work.", "shrug"],
          ["chef", "I answered one at midnight once. The reply came at 12:02. That's when I learned it never ends; it just echoes."],
        ],
      },
      games: {
        say: [
          ["chef", "A fine way to be somewhere else for a while.", "smile"],
          ["chef", "Tell the final boss the chef says hello. We worked together once. Different project."],
        ],
      },
      tired: {
        say: [
          ["chef", "Then no plans. Tired people shouldn't have to schedule anything."],
          ["chef", "Eat slowly. The door stays open."],
        ],
      },
    },
  },
  {
    id: "life-games",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Do you play video games?", "Serious question. Video games: yes or no?"], "brow"]],
        ask: [
          { say: "Yes. Too many.", to: "many", tone: "playful" },
          { say: "I used to. No time now.", to: "used", tone: "unsure" },
          { say: "Only the ones where you farm.", to: "farm", tone: "content" },
          { say: "Not really.", to: "no", tone: "decline" },
        ],
      },
      many: {
        say: [
          ["chef", "There's no such thing as too many. There's only 'one more turn', and then it's morning."],
          ["chef", "I played a city builder for a whole weekend once. Best-run project of my life. Nobody asked for a status update.", "smile"],
        ],
      },
      used: {
        say: [
          ["chef", "That happens. The time goes somewhere and doesn't leave a forwarding address."],
          ["chef", "The save file's probably still there. Patient things, save files.", "smile"],
        ],
      },
      farm: {
        say: [
          ["chef", "Ah. Seasons, crops, no stakeholders. I understand completely.", "nod"],
          ["chef", "This shop is basically that, except the turnips are noodles and the cat is real."],
          ["cat", "prrt"],
        ],
      },
      no: { say: [["chef", "Fair. Life has enough side quests already.", "shrug"]] },
    },
  },
  {
    id: "life-rain",
    kind: "chat",
    theme: "life",
    sky: ["rain", "storm"],
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Do you like the rain?", "Listen to that. Do you like the rain?"], "think"]],
        ask: [
          { say: "Yes. Everything gets quieter.", to: "quiet", tone: "content" },
          { say: "Not when I'm out in it.", to: "out", tone: "disagree" },
          { say: "Only from inside.", to: "inside", tone: "playful" },
          { say: "I'll just listen to it.", to: "listen", tone: "decline" },
        ],
      },
      quiet: {
        say: [
          ["chef", "It does. It gives the whole street permission to stay in.", "nod"],
          ["chef", "Rain is the only thing that ever cancelled a meeting of mine without apologising."],
        ],
      },
      out: {
        say: [
          ["chef", "Fair. Rain is a much better idea from behind glass.", "shrug"],
          ["chef", "Your shoes, I imagine, have filed a complaint."],
        ],
      },
      inside: {
        say: [
          ["chef", "Same. That's why I bought a shop with a roof.", "smile"],
          ["chef", "Took me twenty years to get the requirements right. Turns out it was just 'roof'."],
        ],
      },
      listen: {
        say: [["stage", "The chef says nothing more. The rain carries on without either of you."]],
      },
    },
  },
  {
    id: "life-masarap",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Ano yung pinakamasarap na nakain mo ngayong taon?", "Tanong ng kusinero: ano'ng pinakamasarap na nakain mo ngayong taon?"], "think"]],
        ask: [
          { say: "Luto sa bahay.", to: "bahay", tone: "content" },
          { say: "Itong noodles, syempre.", to: "bola", tone: "playful" },
          { say: "Fishball sa kanto, alas-dos ng madaling-araw.", to: "fishball", tone: "absurd" },
          { say: "Di ko maalala. Sa harap ng laptop ako kumakain.", to: "laptop", tone: "tired" },
        ],
      },
      bahay: {
        say: [["chef", "Walang tatalo diyan. Walang restaurant na kilala ka gaya ng nagluluto sa bahay.", "nod"]],
      },
      bola: {
        say: [
          ["chef", "Bola. Pero tatanggapin ko.", "smile"],
          ["stage", "The chef sets down another bowl without a word."],
        ],
        do: "refill",
      },
      fishball: {
        say: [
          ["chef", "Respeto. Walang standards ang gutom ng alas-dos, at palagi siyang tama.", "nod"],
          ["chef", "Matamis o maanghang na sawsawan? Huwag mo nang sagutin. Alam ko na. Pareho."],
        ],
      },
      laptop: {
        say: [
          ["chef", "Ganun talaga pag sunod-sunod ang araw. Nagiging pare-pareho ang lasa ng lahat."],
          ["chef", "Hindi marunong magtimpla ang laptop. Dito, wala siya. Kaya medyo mas masarap.", "smile"],
        ],
      },
    },
  },
  {
    id: "life-kaibigan",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["May kaibigan ka bang matagal mo nang hindi nakakausap?", "Naalala ko lang. May kaibigan ka bang matagal mo nang hindi nakakausap?"], "think"]],
        ask: [
          { say: "Marami. Nakakahiya nang mag-message.", to: "hiya", tone: "unsure" },
          { say: "Oo, at nami-miss ko sila.", to: "miss", tone: "tired" },
          { say: "Wala, updated kami sa group chat.", to: "gc", tone: "content" },
          { say: "Iba na lang pag-usapan natin.", to: "iba", tone: "redirect" },
        ],
      },
      hiya: {
        say: [
          ["chef", "Ganyan talaga pag tumagal. Lumalaki yung hiya habang lumilipas ang panahon."],
          ["chef", "Pero kadalasan, ganun din ang iniisip ng kabila. Dalawang taong parehong nahihiyang mag-'hi'.", "smile"],
        ],
      },
      miss: {
        say: [
          ["chef", "Mabigat yan. Nandiyan pa sila, pero malayo na."],
          ["chef", "May kaibigan ako, huli kaming nag-usap noong nag-resign ako. Ang huling mensahe niya: 'Sure ka?'", "think"],
          ["chef", "Hindi ko pa nasasagot. Sure na ako ngayon. Baka sabihin ko na rin sa kanya."],
        ],
      },
      gc: {
        say: [
          ["chef", "Ah, yung group chat. Puro memes at sabay-sabay na 'happy birthday'.", "flat"],
          ["chef", "Pero buhay pa. Mahalaga yun."],
        ],
      },
      iba: { say: [["chef", "Sige. Ang sabaw na lang muna.", "nod"]] },
    },
  },
  {
    id: "life-bakasyon",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Kailan ka huling nagbakasyon? Yung totoo. Walang laptop sa maleta.", "Huling bakasyon mo? Yung walang laptop, ha."], "brow"]],
        recall: {
          if: "side-projects",
          say: [["chef", "Kailan ka huling nagbakasyon? Hindi kasama yung weekend na inubos mo sa side project.", "brow"]],
        },
        ask: [
          { say: "Ngayong taon lang.", to: "ngayon", tone: "content" },
          { say: "Hindi ko na maalala.", to: "matagal", tone: "unsure" },
          { say: "Long weekend, pwede na ba?", to: "weekend" },
          { say: "Ayoko munang isipin.", to: "ayoko", tone: "decline" },
        ],
      },
      ngayon: {
        say: [["chef", "Ayos. Nag-check ka ba ng email?", "brow"]],
        ask: [
          { say: "Hindi. Kahit isang beses.", to: "hindi" },
          { say: "Konti lang.", to: "konti" },
          { say: "Syempre.", to: "syempre", tone: "playful" },
        ],
      },
      hindi: { say: [["chef", "Ang galing. Ilang dekada nang sinusubukan ng mga engineer yan.", "smile"]] },
      konti: {
        say: [
          ["chef", "'Konti lang.' Ganyan din nagsisimula ang bawat incident.", "flat"],
          ["chef", "Pero sige. Mas okay ang bakasyong may konting email kaysa email na may konting bakasyon."],
        ],
      },
      syempre: {
        say: [
          ["stage", "The chef looks at you for a long moment, then goes back to stirring."],
          ["chef", "Hindi kita masisisi. Ako rin dati. Dinala ko pa yung laptop sa beach.", "sigh"],
        ],
      },
      matagal: {
        say: [
          ["chef", "Matagal na pala."],
          ["chef", "Yung pusa, apat na beses nagbabakasyon araw-araw. Hindi pa siya nagpaalam kahit minsan.", "cat"],
        ],
      },
      weekend: { say: [["chef", "Pasok yan. Basta nakalimutan mo kung anong araw na, bakasyon yan.", "nod"]] },
      ayoko: { say: [["chef", "Sige. Trabaho rin minsan ang pag-iisip ng bakasyon.", "nod"]] },
    },
  },
  {
    id: "life-bored",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["When was the last time you were properly bored?", "Honest question. When were you last truly, properly bored?"], "think"]],
        ask: [
          { say: "Never. There's always my phone.", to: "phone" },
          { say: "Right now, actually.", to: "now", tone: "playful" },
          { say: "I like time alone with nothing to do.", to: "alone", tone: "content" },
          { say: "I don't really get bored.", to: "never", tone: "decline" },
        ],
      },
      phone: {
        say: [
          ["chef", "When I was young, boredom lasted whole afternoons. Some of my best ideas came out of them.", "think"],
          ["chef", "Also some of my worst. But they were mine."],
        ],
      },
      now: {
        say: [
          ["stage", "The chef stares at you, then very slowly stirs the broth, one full turn."],
          ["chef", "Better?", "stare"],
          ["cat", "mrrp"],
        ],
      },
      alone: {
        say: [
          ["chef", "Good company, yourself. Underrated. Never books a sync.", "smile"],
          ["chef", "I'll be over here. Not interrupting."],
        ],
      },
      never: { say: [["chef", "Lucky. Or very busy. Hard to tell from this side of the counter.", "shrug"]] },
    },
  },
  {
    id: "life-cat-country",
    kind: "chat",
    theme: "life",
    weight: 0.7,
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "I've been thinking.", "cat"],
          ["chef", "If the cat ran the country, what would his first policy be?"],
        ],
        ask: [
          { say: "Mandatory naps.", to: "naps", tone: "playful" },
          { say: "Abolish Mondays.", to: "mondays", tone: "playful" },
          { say: "Fish as currency.", to: "fish", tone: "absurd" },
          { say: "He'd delegate everything to you.", to: "delegate", tone: "absurd" },
        ],
      },
      naps: {
        say: [
          ["chef", "Already in effect. He signed it years ago. Into a cushion.", "nod"],
          ["stage", "The cat is now wearing a tiny chef's hat. Nobody saw it happen."],
          ["chef", "Productivity is down. Morale has never been higher."],
        ],
        do: "catHat",
      },
      mondays: {
        say: [
          ["chef", "He doesn't know what a Monday is. That's the whole policy. You simply never find out.", "think"],
          ["chef", "Honestly, it's the most coherent platform I've heard this year."],
        ],
      },
      fish: {
        say: [
          ["chef", "Then he's very rich and I'm very poor. Which, to be fair, is already the situation.", "flat"],
          ["cat", "prrt"],
        ],
      },
      delegate: {
        say: [
          ["chef", "He already does. Who do you think runs this shop?", "stare"],
          ["stage", "The cat opens one eye, as if to confirm the org chart."],
          ["cat", "…"],
        ],
      },
    },
  },
  {
    id: "life-pagtanda",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [
          ["stage", "The chef pulls a single grey hair off his sleeve and studies it under the lamp."],
          ["chef", "Uy. Bago 'to.", "brow"],
          ["chef", "Ikaw, naiisip mo ba yung pagtanda?"],
        ],
        ask: [
          { say: "Minsan. Medyo nakakakaba.", to: "kaba", tone: "unsure" },
          { say: "Hindi. Mas gusto ko ako ngayon.", to: "gusto", tone: "content" },
          { say: "Bata pa ako, salamat.", to: "bata", tone: "playful" },
          { say: "Iba na lang pag-usapan natin.", to: "iba", tone: "redirect" },
        ],
      },
      kaba: {
        say: [
          ["chef", "Normal lang yan. Kakaiba talaga, tumatanda ka nang walang release notes."],
          ["chef", "Ako, nagfa-file na ng bug report yung tuhod ko. Hindi ko na tina-triage.", "shrug"],
        ],
      },
      gusto: {
        say: [
          ["chef", "Pareho tayo. Hindi mo na kailangang manalo sa bawat argumento. Ang laking tipid sa oras.", "nod"],
        ],
      },
      bata: { say: [["chef", "Sige. May warranty pa yang tuhod mo.", "flat"]] },
      iba: { say: [["chef", "Sige. Mas madaling usapan ang sabaw.", "nod"]] },
    },
  },

  // ——— philosophy ———
  {
    id: "life-committee",
    kind: "chat",
    theme: "philosophy",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Anything from work follow you in here tonight?", "Did something from work come in with you? It happens."]]],
        ask: [
          { say: "The architecture committee rejected my design.", to: "rejected", tone: "frustrated" },
          { say: "Just the usual.", to: "usual" },
          { say: "No. Work stays at work.", to: "stays", tone: "content" },
          { say: "I'd rather not say.", to: "drop", tone: "decline" },
        ],
      },
      rejected: {
        say: [
          ["chef", "That stings, especially when you put real work into it."],
          ["chef", "Can you control what the architecture committee decides?", "think"],
        ],
        recall: {
          if: "meeting",
          say: [
            ["chef", "That stings. And after that meeting, too. Your day had a lot of rooms in it."],
            ["chef", "Can you control what the architecture committee decides?", "think"],
          ],
        },
        ask: [
          { say: "Not really.", to: "notreally" },
          { say: "I can still change their minds.", to: "influence", tone: "ambitious" },
          { say: "Maybe I should have done it better.", to: "better", tone: "unsure" },
          { say: "Let's leave it there.", to: "drop", tone: "decline" },
        ],
      },
      notreally: {
        say: [
          ["chef", "Then why are you letting them season your dinner?", "brow"],
          ["chef", "Be annoyed. That part's yours, and it's fair. The decision was theirs."],
        ],
      },
      influence: {
        say: [
          ["chef", "True. You can't decide for them, but you can move them. Better arguments, better timing, a smaller diagram.", "nod"],
          ["chef", "Influence is slower than control. It's also the only one that was ever on offer."],
        ],
      },
      better: {
        say: [
          ["chef", "Maybe. Or maybe it was good and they wanted something else. Both happen. Often on the same day."],
          ["chef", "Responsibility is not the same thing as control. The design is yours. Their decision isn't.", "think"],
        ],
      },
      usual: {
        say: [
          ["chef", "The usual is plenty to follow anyone home.", "nod"],
          ["chef", "There's a hook by the door. Most people's work hangs there for the length of a bowl."],
        ],
      },
      stays: {
        say: [["chef", "Look at that. Boundaries. Took me twenty years and a noodle shop to learn that one.", "smile"]],
      },
      drop: { say: [["chef", "Of course.", "nod"]] },
    },
  },
  {
    id: "life-busy",
    kind: "chat",
    theme: "philosophy",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "A customer told me last week that if you're not busy, you're falling behind.", "think"],
          ["chef", "Is that true?"],
        ],
        ask: [
          { say: "Yes. Standing still is falling behind.", to: "yes", tone: "ambitious" },
          { say: "No. Busy isn't the same as fulfilled.", to: "no", tone: "disagree" },
          { say: "I've never really thought about it.", to: "never", tone: "unsure" },
          { say: "Too deep for this time of night.", to: "deep", tone: "redirect" },
        ],
      },
      yes: {
        say: [
          ["chef", "Could be. Behind whom, though?", "think"],
          ["stage", "He doesn't wait for an answer. The question stays on the stove, simmering."],
        ],
      },
      no: {
        say: [
          ["chef", "I think so too. Although I was busy for twenty years before I believed it, so I can't take much credit.", "smile"],
        ],
      },
      never: {
        say: [
          ["chef", "Most of what we believe arrives that way. Nobody remembers ordering it.", "think"],
        ],
      },
      deep: { say: [["chef", "Fair. It's a daytime question.", "nod"]] },
    },
  },
  {
    id: "life-without-the-job",
    kind: "chat",
    theme: "philosophy",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "If someone asked who you are, and you weren't allowed to mention your job, what would you say?", "think"],
        ],
        ask: [
          { say: "…I'd have to think about that.", to: "think", tone: "unsure" },
          { say: "Easy. Plenty of things.", to: "easy", tone: "content" },
          { say: "My job is most of who I am.", to: "most", tone: "disagree" },
          { say: "Pass.", to: "pass", tone: "decline" },
        ],
      },
      think: {
        say: [
          ["chef", "That's honest. It's a harder question than it sounds."],
          ["chef", "A job can be important without being your entire identity. I only worked that out once mine was gone."],
          ["stage", "The chef sets down a bowl of his own and eats beside you, saying nothing more."],
        ],
        do: "chefBowl",
      },
      easy: {
        say: [["chef", "Good. Those things tend to outlast reorgs.", "nod"]],
      },
      most: {
        say: [
          ["chef", "That's not wrong. Work can carry a lot of what we care about.", "nod"],
          ["chef", "Mine was most of me, too. I don't regret it. I was just surprised what was underneath when it went.", "think"],
        ],
      },
      pass: { say: [["chef", "Fair. Nobody owes a noodle shop their identity.", "smile"]] },
    },
  },
  {
    id: "life-right-broth",
    kind: "chat",
    theme: "philosophy",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "A customer told me my broth is wrong. Not bad. Wrong.", "flat"],
          ["chef", "Is there a right way to make broth?"],
        ],
        ask: [
          { say: "Yes. There's a proper method.", to: "method", tone: "disagree" },
          { say: "If people like it, it's right.", to: "like" },
          { say: "Depends who you ask.", to: "depends", tone: "unsure" },
          { say: "Your broth is fine.", to: "fine", tone: "playful" },
        ],
      },
      method: {
        say: [
          ["chef", "There is, and it exists for good reasons. A method is what people learned before we got here.", "nod"],
          ["chef", "I still check the bowls at the end. The empty ones tell me more than the recipe does."],
        ],
      },
      like: {
        say: [
          ["chef", "That's roughly where I landed. I spent years arguing about the right way.", "shrug"],
          ["chef", "The people eating never once asked."],
        ],
      },
      depends: {
        say: [
          ["chef", "It usually does. The hard part is finding out what it depends on before anyone starts a war about it.", "think"],
        ],
      },
      fine: {
        say: [
          ["chef", "Thank you. I'll tell him. He'll say I'm wrong about that too.", "smile"],
        ],
      },
    },
  },
  {
    id: "life-big-decision",
    kind: "chat",
    theme: "philosophy",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Any big decisions coming up?", "Deciding anything big these days?"], "think"]],
        ask: [
          { say: "Yes, and I can't tell which way is right.", to: "cant", tone: "unsure" },
          { say: "Lots of small ones. All annoying.", to: "small", tone: "frustrated" },
          { say: "No. Everything's decided.", to: "decided", tone: "content" },
          { say: "Not tonight.", to: "nottonight", tone: "decline" },
        ],
      },
      cant: {
        say: [
          ["chef", "That's an uncomfortable place to stand."],
          ["chef", "Certainty is expensive. Sometimes good judgment is enough.", "think"],
          ["chef", "I don't know which way is right either. The broth is ready, though."],
        ],
      },
      small: {
        say: [
          ["chef", "The small ones pile up. Nobody gives you a week to think about lunch."],
          ["chef", "I solved that by only having one thing on the menu. Mostly.", "shrug"],
        ],
      },
      decided: {
        say: [["chef", "A rare evening. I'll try not to bring anything up.", "smile"]],
      },
      nottonight: { say: [["chef", "Fair. Tonight is for noodles.", "nod"]] },
    },
  },
  {
    id: "life-just-noodles",
    kind: "chat",
    theme: "philosophy",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "People sometimes ask me what the noodles mean.", "think"],
          ["chef", "Do you ever look for meaning in a bowl of soup?"],
        ],
        ask: [
          { say: "Everything means something.", to: "everything", tone: "disagree" },
          { say: "No. It's just soup.", to: "soup", tone: "content" },
          { say: "Only when it's this good.", to: "good", tone: "playful" },
          { say: "I'm just here to eat.", to: "eat", tone: "decline" },
        ],
      },
      everything: {
        say: [
          ["chef", "Could be. I can't rule it out.", "shrug"],
          ["chef", "I used to think every outage was a lesson and every meeting a sign. Then one night it rained, and that was all it did."],
          ["chef", "The rain doesn't need a roadmap. It was lovely anyway."],
        ],
      },
      soup: {
        say: [
          ["chef", "A bowl of noodles can simply be a bowl of noodles.", "nod"],
          ["chef", "Took me twenty years and several design documents to arrive at that."],
        ],
      },
      good: {
        say: [
          ["chef", "Flattery. It works every time, and I'm not ashamed.", "smile"],
          ["stage", "The chef adds a little more broth to your bowl and says nothing about what it means."],
        ],
      },
      eat: { say: [["chef", "Then it's working.", "nod"]] },
    },
  },
];
