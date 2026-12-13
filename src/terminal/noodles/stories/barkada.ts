import type { Scenario } from "../types";

/**
 * Barkada: the chef in Filipino and Taglish (the first eight), then the
 * chef's unhinged side, played completely straight (the last six).
 */
export const BARKADA: Scenario[] = [
  // ——— sa Tagalog at Taglish ———
  {
    id: "bk-kumain-muna",
    kind: "chat",
    theme: "meetings",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Kumusta ang araw? Puro meeting ba?", "Kumusta ang araw mo? Meeting na naman ba?"]]],
        ask: [
          { say: "Tatlong meeting. Sunod-sunod.", to: "tatlo", tone: "frustrated", sets: "meeting" },
          { say: "Hindi naman. Okay lang ang araw ko.", to: "okay", tone: "content", sets: "good-day" },
          { say: "May meeting pa kami bukas tungkol dito.", to: "bukas", tone: "playful" },
          { say: "Gusto ko lang kumain.", to: "kain", tone: "decline" },
        ],
      },
      tatlo: {
        say: [
          ["chef", "Tatlo, sunod-sunod. Nakakaubos yun.", "nod"],
          ["chef", "Bawal ang meeting dito. Kumain ka muna."],
          ["chef", "May napagdesisyunan ba kahit isa?", "brow"],
        ],
        ask: [
          { say: "Wala.", to: "wala" },
          { say: "Meron. Mag-meeting ulit.", to: "ulit", tone: "playful" },
          { say: "Ayoko nang pag-usapan.", to: "tama", tone: "decline" },
        ],
      },
      wala: {
        say: [
          ["chef", "Tatlong oras, walang desisyon. Hindi yan meeting. Sabay-sabay lang kayong naghintay.", "flat"],
          ["chef", "Dito, isa lang ang kailangang desisyunan. Kung may itlog. May itlog."],
        ],
      },
      ulit: {
        say: [
          ["chef", "Siyempre.", "stare"],
          ["stage", "The chef stirs the broth for a long moment."],
          ["chef", "Sa susunod, isama niyo na yung sabaw. Para may mainit man lang sa kwarto."],
        ],
      },
      tama: { say: [["chef", "Sige. Tapos na ang agenda.", "nod"]] },
      okay: {
        say: [
          ["chef", "'Okay lang.' Maganda yan.", "smile"],
          ["chef", "Hindi kailangang laging 'great'. Karamihan ng araw, okay lang. Hindi yun kulang."],
        ],
      },
      bukas: {
        say: [
          ["chef", "Meeting tungkol sa meeting.", "stare"],
          ["stage", "He takes a marker, writes something, and hangs it on the post: MEETINGS PERMANENTLY DISCONTINUED."],
          ["chef", "Kung may meeting tungkol sa sabaw, hindi na ako a-attend. Nakasulat na."],
        ],
        do: "sign",
      },
      kain: { say: [["chef", "Tama. Yun lang naman talaga ang agenda.", "nod"]] },
    },
  },
  {
    id: "bk-may-itlog-pa",
    kind: "chat",
    theme: "incidents",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Tahimik ba ang production ngayong gabi?", "Kumusta ang production? Tahimik ba?"]]],
        ask: [
          { say: "Hindi. May incident kanina.", to: "incident", tone: "frustrated", sets: "incident" },
          { say: "Tahimik. Medyo nakakatakot nga.", to: "tahimik", tone: "playful" },
          { say: "Wala akong production. Ang sarap.", to: "wala", tone: "content" },
          { say: "Ayoko munang isipin ang trabaho.", to: "ayoko", tone: "decline" },
        ],
      },
      incident: {
        say: [
          ["chef", "Ay. Nakakapagod yan, lalo na kung ikaw ang naka-on-call.", "nod"],
          ["chef", "May problema sa production? Sige. May itlog pa naman."],
          ["stage", "He slides a second egg into your bowl, without ceremony."],
          ["chef", "Naayos na ba?"],
        ],
        ask: [
          { say: "Oo. Isang linya lang pala.", to: "linya", tone: "content" },
          { say: "Hindi pa. Bukas ulit.", to: "bukas", tone: "tired" },
          { say: "Ayoko nang pag-usapan.", to: "itlog", tone: "decline" },
        ],
      },
      linya: {
        say: [
          ["chef", "Apat na oras, isang linya.", "flat"],
          ["chef", "Laging ganyan. Hindi ko alam kung bakit. Nag-retire na ako, hindi ko pa rin alam."],
        ],
      },
      bukas: {
        say: [
          ["chef", "Mabigat yung may naiwan pa para bukas.", "nod"],
          ["chef", "Hindi ko sasabihing kalimutan mo. Pero hindi rin siya maaayos ng sabaw na 'to."],
          ["chef", "Yung itlog, sa'yo pa rin."],
        ],
      },
      itlog: { say: [["chef", "Sige. Itlog lang muna."]] },
      tahimik: {
        say: [
          ["chef", "Tahimik na production. Parang pusang biglang hindi gumagalaw.", "cat"],
          ["chef", "Huwag mong titigan. Baka maramdaman."],
        ],
      },
      wala: {
        say: [
          ["chef", "Dati may production din ako. Ngayon, kaldero na lang.", "think"],
          ["chef", "Mas mataas pa ang uptime niya kaysa sa lahat ng sinuportahan ko."],
        ],
      },
      ayoko: { say: [["chef", "Sige. Walang production dito. Sabaw lang."]] },
    },
  },
  {
    id: "bk-isang-kaldero",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Alam mo kung bakit isang kaldero lang ang gamit ko?", "Napansin mo? Isang kaldero lang dito. Alam mo kung bakit?"]]],
        ask: [
          { say: "Bakit?", to: "kwento", tone: "open" },
          { say: "Kasi mura?", to: "mura", tone: "playful" },
          { say: "Hindi na kailangan. Masarap naman.", to: "masarap", tone: "decline" },
        ],
      },
      mura: {
        say: [["chef", "Yun din. Pero hindi yun ang buong kwento.", "shrug"]],
        next: "kwento",
      },
      kwento: {
        say: [
          ["chef", "Nag-microservices kami dati. Isang team sa noodles, isang team sa sabaw, isang team sa itlog."],
          ["chef", "Tapos may platform team para sa mangkok."],
          ["chef", "Ayun. Malamig na yung sabaw bago dumating yung noodles.", "flat"],
          ["chef", "Ikaw? Monolith o microservices?"],
        ],
        ask: [
          { say: "Monolith. Walang hiya.", to: "monolith", tone: "content" },
          { say: "Microservices. Gumagana naman sa amin.", to: "micro", tone: "disagree" },
          { say: "Depende, eh.", to: "depende", tone: "unsure" },
          { say: "Iba na lang pag-usapan natin.", to: "iba", tone: "redirect" },
        ],
      },
      monolith: { say: [["chef", "Respeto. Isang kaldero, isang deploy, isang sakit ng ulo. Hindi tatlo.", "nod"]] },
      micro: {
        say: [
          ["chef", "Totoo, minsan tama talaga. Lalo na kung sampung team kayo at sampung kusina.", "nod"],
          ["chef", "Ako, mag-isa lang. Pati yung pusa, hindi ko ma-assign."],
        ],
      },
      depende: {
        say: [
          ["chef", "Depende talaga. Yan lang ang tapat na sagot diyan.", "nod"],
          ["chef", "Kaya isang kaldero na lang ako. Para hindi na depende."],
        ],
      },
      iba: { say: [["chef", "Sige. Hindi naman ako bitter. Halos."]] },
      masarap: { say: [["chef", "Tama. Hindi kailangan ng backstory ang sabaw.", "smile"]] },
    },
  },
  {
    id: "bk-side-project",
    kind: "chat",
    theme: "side",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["May side project ka ba ngayon?", "Ilan ang side project mo ngayon? Tapat lang."]]],
        ask: [
          { say: "Isa lang.", to: "isa", tone: "content" },
          { say: "Apat. Lima kasama yung domain na binili ko.", to: "apat", tone: "playful", sets: "side-projects" },
          { say: "Wala. Pahinga muna.", to: "wala", tone: "content" },
          { say: "Sikreto.", to: "sikreto", tone: "decline" },
        ],
      },
      isa: {
        say: [
          ["chef", "Isa lang. Kontrolado.", "brow"],
          ["chef", "Karamihan ng umuupo diyan, 'isa lang' daw. Tapos lima pala."],
        ],
      },
      apat: {
        say: [
          ["chef", "Isa pang side project? Hindi ka pa nadadala?", "stare"],
          ["chef", "May natapos na ba kahit isa?"],
        ],
        ask: [
          { say: "Wala pa. Pero malapit na.", to: "malapit", tone: "ambitious" },
          { say: "Hindi ko naman kailangang tapusin.", to: "hindi", tone: "content" },
          { say: "Nakakapagod na rin, actually.", to: "pagod", tone: "tired", sets: "tired" },
          { say: "Next question.", to: "next", tone: "redirect" },
        ],
      },
      malapit: {
        say: [
          ["chef", "'Malapit na.'", "smile"],
          ["chef", "Ako rin. Malapit na yung recipe ng sabaw na 'to. Labing-isang taon na."],
        ],
      },
      hindi: {
        say: [
          ["chef", "Tama ka. Hindi lahat ng ginagawa, kailangang i-ship.", "think"],
          ["chef", "Yung iba, para lang may iniisip kang maganda bago matulog."],
        ],
      },
      pagod: {
        say: [
          ["chef", "Oo. Mabigat din yung mga bagay na hindi pa tapos, kahit ikaw lang ang nakakaalam.", "nod"],
          ["chef", "Hindi ko alam kung alin ang bibitawan mo, o kung may bibitawan man. Hindi rin naman kailangang ngayong gabi."],
        ],
      },
      next: { say: [["chef", "Fair. Masakit na tanong yun.", "nod"]] },
      wala: {
        say: [
          ["chef", "Wala. Ang ganda pakinggan.", "smile"],
          ["stage", "The chef nods slowly, as if someone had just described a beach."],
        ],
      },
      sikreto: { say: [["chef", "Sige. Walang magtatanong kung kailan ang launch."]] },
    },
  },
  {
    id: "bk-hindi-ka-server",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [["chef", "Kailan ka huling nagpahinga? Yung totoong pahinga, hindi yung nag-scroll lang."]],
        recall: {
          if: "tired",
          say: [
            ["chef", "Sabi mo kanina, pagod ka. Hindi ko na itatanong kung bakit.", "nod"],
            ["chef", "Kailan ka huling nagpahinga? Yung totoo."],
          ],
        },
        ask: [
          { say: "Hindi ko na matandaan.", to: "matagal", tone: "tired", sets: "tired" },
          { say: "Ngayon. Ito na yun.", to: "ngayon", tone: "content" },
          { say: "Hindi ko kailangan ng pahinga.", to: "kaya", tone: "disagree" },
          { say: "Ayokong pag-usapan yan.", to: "sige", tone: "decline" },
        ],
      },
      matagal: {
        say: [
          ["chef", "Ganyan pag sunod-sunod. Hindi mo na napapansin kung kailan ka huling tumigil.", "nod"],
          ["chef", "Magpahinga ka rin. Hindi ka naman server."],
          ["chef", "Kahit nga server, may maintenance window."],
        ],
      },
      ngayon: {
        say: [
          ["chef", "Ayos. Hindi na ako magsasalita masyado, baka masira ko.", "smile"],
          ["stage", "The chef goes back to stirring, a little more quietly than before."],
        ],
      },
      kaya: {
        say: [
          ["chef", "Siguro nga. May mga tao at may mga panahong ganyan talaga.", "shrug"],
          ["chef", "Bukas pa rin ang stool hanggang madaling-araw. Hindi siya nagtatanong kung kailangan mo."],
        ],
      },
      sige: { say: [["chef", "Sige. Walang tanong-tanong."]] },
    },
  },
  {
    id: "bk-walang-diagram",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Dati, kapag may mabigat akong iniisip, gumagawa ako ng diagram sa isip. May mga arrow pa."],
          ["chef", "Tapos may magtatanong lang ng 'Kumain ka na ba?' at wala na yung diagram."],
          ["chef", "Ikaw, may iniisip ka bang ganyan ngayon?", "think"],
        ],
        ask: [
          { say: "Meron. Ang daming boxes at arrows.", to: "meron", tone: "unsure" },
          { say: "Gawan natin ng diagram.", to: "diagram", tone: "playful" },
          { say: "Wala. Pero hindi pa ako kumakain.", to: "gutom", tone: "open" },
          { say: "Mas gusto kong hindi pag-usapan.", to: "hindi", tone: "decline" },
        ],
      },
      meron: {
        say: [
          ["chef", "Ganun talaga kapag maraming gumagalaw na parte. Hindi siya madaling ayusin.", "nod"],
          ["chef", "Hindi lahat ng problema kailangan ng architecture diagram. Yung iba, tulog lang. Yung iba, oras."],
          ["chef", "Hindi ko alam kung alin yung sa'yo. Mainit pa naman ang sabaw habang inaalam mo."],
        ],
      },
      diagram: {
        say: [
          ["stage", "An enormous architecture diagram unrolls down the counter and over the edge."],
          ["chef", "Ayan. Tatlumpu't dalawang box. Isa lang ang may laman: 'kumain'.", "flat"],
        ],
        recall: {
          if: "side-projects",
          say: [
            ["stage", "An enormous architecture diagram unrolls down the counter and over the edge."],
            ["chef", "Ayan. Isang box para sa bawat side project mo. Kulang ang counter.", "flat"],
          ],
        },
        do: "diagram",
      },
      gutom: {
        say: [
          ["chef", "Yun pala ang totoong problema. Sandali.", "brow"],
          ["stage", "A fresh bowl lands in front of you before you can say anything."],
          ["chef", "Ayan. Naayos na. Walang diagram."],
        ],
        do: "refill",
      },
      hindi: { say: [["chef", "Sige. Nandito lang ang sabaw.", "nod"]] },
    },
  },
  {
    id: "bk-kape-na-naman",
    kind: "chat",
    theme: "life",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Nakailang kape ka na ngayong araw?", "Ilang tasa na ng kape ngayong araw? Tapat lang."]]],
        ask: [
          { say: "Isa lang.", to: "isa", tone: "content" },
          { say: "Hindi ko na binibilang.", to: "bilang", tone: "playful" },
          { say: "Tsaa ako, actually.", to: "tsaa", tone: "disagree" },
          { say: "Pass.", to: "pass", tone: "decline" },
        ],
      },
      isa: {
        say: [
          ["chef", "Isa. Halos kahina-hinala.", "brow"],
          ["chef", "Hindi ako magre-report. Wala naman akong pagre-reportan."],
        ],
      },
      bilang: {
        say: [
          ["chef", "Kape na naman? Tubig din minsan.", "brow"],
          ["stage", "He sets a glass of water beside your bowl, without comment."],
          ["chef", "Tanong lang. Kape para gising, o kape para may hawak?", "think"],
        ],
        ask: [
          { say: "Para gising.", to: "gising", tone: "tired" },
          { say: "Para may hawak.", to: "hawak", tone: "content" },
          { say: "Pareho.", to: "pareho", tone: "playful" },
          { say: "Basta kape.", to: "basta", tone: "decline" },
        ],
      },
      gising: {
        say: [
          ["chef", "Mahaba na ang araw kapag kape na lang ang nagpapagising.", "nod"],
          ["chef", "Yung tubig, hindi payo yan. Naubusan lang talaga ako ng kape."],
        ],
      },
      hawak: {
        say: [
          ["chef", "Ako rin.", "smile"],
          ["chef", "Kaya laging may sandok sa kamay ko. Hindi ko naman laging ginagamit."],
        ],
      },
      pareho: {
        say: [
          ["chef", "Kaya hindi ka makatulog. Kaya kape ulit.", "flat"],
          ["chef", "Napakagandang feedback loop. Walang circuit breaker."],
        ],
      },
      basta: { say: [["chef", "Sige. Hindi naman ako barista."]] },
      tsaa: {
        say: [
          ["chef", "Tama. Hindi lahat kape. Ako lang ang nag-assume.", "nod"],
          ["chef", "Kasalanan ng dati kong opisina. Doon, ang tubig ay sangkap lang ng kape."],
        ],
      },
      pass: { say: [["chef", "Pass. Valid na sagot yan dito.", "nod"]] },
    },
  },
  {
    id: "bk-hindi-required",
    kind: "chat",
    theme: "career",
    start: "open",
    nodes: {
      open: {
        say: [["chef", "Tanong lang. Kapag kumakain ka, kumakain ka lang ba? O may binabasa ka rin?"]],
        ask: [
          { say: "Laging may Slack. O email.", to: "slack", tone: "tired" },
          { say: "Kumakain lang. Ito lang.", to: "lang", tone: "content" },
          { say: "Kaya ko namang sabay.", to: "sabay", tone: "disagree" },
          { say: "Kain na lang tayo.", to: "kain", tone: "redirect" },
        ],
      },
      slack: {
        say: [
          ["chef", "Mahirap umalis sa trabaho kapag nasa bulsa mo siya.", "nod"],
          ["chef", "Hindi ka required maging productive habang kumakain. Walang standup sa mangkok."],
          ["chef", "Ano'ng nangyayari kapag hindi mo nabasa agad?", "think"],
        ],
        ask: [
          { say: "Wala naman, actually.", to: "wala", tone: "unsure" },
          { say: "May magagalit.", to: "galit", tone: "unsure" },
          { say: "Ayoko nang isipin.", to: "isip", tone: "decline" },
        ],
      },
      wala: {
        say: [
          ["chef", "Minsan yan ang nakakagulat. Na wala naman pala.", "nod"],
          ["stage", "He lets that sit, and stirs."],
        ],
      },
      galit: {
        say: [
          ["chef", "Totoo, may mga trabahong ganyan. Hindi ko yan babalewalain.", "nod"],
          ["chef", "Wala akong matalinong sagot diyan. Yung sabaw lang ang sigurado ako."],
        ],
      },
      isip: { say: [["chef", "Sige. Huwag na."]] },
      lang: {
        say: [
          ["chef", "Bihira yan.", "smile"],
          ["chef", "Gusto sana kitang i-hire. Pero ayokong masira."],
        ],
      },
      sabay: {
        say: [
          ["chef", "Kaya talaga ng iba. Hindi ako isa sa kanila.", "shrug"],
          ["chef", "Tatlong kaldero na ang nasunog ko dahil sa 'saglit lang 'to'."],
        ],
      },
      kain: { say: [["chef", "Tama. Kain."]] },
    },
  },

  // ——— the unhinged side, played straight ———
  {
    id: "bk-broth-boundaries",
    kind: "chat",
    theme: "absurd",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "I need to tell you something.", "stare"],
          ["chef", "The broth has become self-aware. It has set boundaries."],
        ],
        ask: [
          { say: "What kind of boundaries?", to: "boundaries", tone: "playful" },
          { say: "Has it achieved artificial general broth?", to: "agb", tone: "absurd" },
          { say: "It's soup.", to: "soup", tone: "disagree" },
          { say: "I'd rather not get involved.", to: "out", tone: "decline" },
        ],
      },
      boundaries: {
        say: [
          ["chef", "No ladles after midnight. No being called 'just soup'. It wants to be consulted on garnish."],
          ["chef", "It has asked to speak to you directly.", "think"],
        ],
        ask: [
          { say: "Let it speak.", to: "speak", tone: "absurd" },
          { say: "Is it still safe to eat?", to: "safe", tone: "unsure" },
          { say: "I respect its boundaries.", to: "respect", tone: "content" },
        ],
      },
      speak: {
        say: [
          ["stage", "The broth glows faintly violet. Something in the pot clears its throat."],
          ["chef", "It says, 'Thank you for eating slowly.'"],
          ["chef", "It has never said anything that nice to me. It has never said anything to me at all.", "sigh"],
        ],
        do: "glow",
      },
      safe: {
        say: [
          ["chef", "Fair question. I asked it the same thing.", "nod"],
          ["chef", "It said yes, subject to terms and conditions. I didn't read them. Nobody reads them."],
        ],
      },
      respect: {
        say: [
          ["chef", "Good. It will remember that.", "nod"],
          ["chef", "So will I. I'm a little afraid of it, honestly."],
        ],
      },
      agb: {
        say: [
          ["chef", "Not yet. It's narrow broth. Excellent at being soup. Useless at everything else.", "think"],
          ["chef", "Which is also how I'd describe most of my career. I made peace with it. So did the broth."],
        ],
      },
      soup: {
        say: [
          ["chef", "It is. You're right.", "stare"],
          ["stage", "The chef stirs the pot slowly, as if apologizing to it."],
          ["chef", "I've been alone with it a long time."],
        ],
      },
      out: { say: [["chef", "Wise. It's between me and the broth."]] },
    },
  },
  {
    id: "bk-cat-singapore",
    kind: "chat",
    theme: "absurd",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["Some news. The cat has registered a company in Singapore.", "Don't tell anyone. The cat has registered a company in Singapore."], "cat"]],
        ask: [
          { say: "What does it do?", to: "what", tone: "playful", sets: "cat-company" },
          { say: "Why Singapore?", to: "why", sets: "cat-company" },
          { say: "Is he paying you?", to: "pay", tone: "playful", sets: "cat-company" },
          { say: "Let's talk about something else.", to: "else", tone: "redirect" },
        ],
      },
      what: {
        say: [
          ["chef", "Sleeping-as-a-service. One employee, zero meetings, extraordinary margins."],
          ["chef", "He's raising a seed round, if you're interested.", "brow"],
        ],
        ask: [
          { say: "I'll invest.", to: "invest", tone: "absurd" },
          { say: "What's the valuation?", to: "valuation", tone: "playful" },
          { say: "I'll pass.", to: "pass", tone: "decline" },
        ],
      },
      invest: {
        say: [
          ["chef", "He accepts payment in fish only. He's very firm about that."],
          ["cat", "mrrp."],
          ["chef", "That was the term sheet. You now own two percent of a nap.", "nod"],
        ],
        sound: "purr",
      },
      valuation: {
        say: [
          ["chef", "He won't say. He just stared at me until I stopped asking.", "flat"],
          ["chef", "Which, as I remember it, is how valuations work."],
        ],
      },
      pass: { say: [["chef", "Probably wise. He's very hard to get a meeting with."]] },
      why: {
        say: [
          ["chef", "Tax reasons, he says.", "brow"],
          ["chef", "I didn't know he said things. I'm learning a lot about him from the paperwork."],
        ],
      },
      pay: {
        say: [
          ["chef", "I'm a contractor now. In my own shop.", "sigh"],
          ["chef", "He offered equity. In the cardboard box he sleeps in. I'm considering it."],
        ],
      },
      else: { say: [["chef", "Gladly. I'm under NDA anyway."]] },
    },
  },
  {
    id: "bk-egg-operation",
    kind: "chat",
    theme: "absurd",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Things are tense in the kitchen tonight.", "sigh"],
          ["chef", "The egg is running a parallel operation."],
        ],
        ask: [
          { say: "What kind of operation?", to: "op", tone: "playful" },
          { say: "Shut it down.", to: "shut" },
          { say: "I'd rather not know.", to: "know", tone: "decline" },
        ],
      },
      op: {
        say: [
          ["chef", "A shadow kitchen. It's been serving itself into other people's bowls. Unauthorized. Very efficient."],
          ["chef", "And now one of the noodles has requested diplomatic immunity.", "think"],
        ],
        ask: [
          { say: "Grant it.", to: "grant", tone: "absurd" },
          { say: "On what grounds?", to: "grounds", tone: "playful" },
          { say: "Leave me out of this.", to: "leave", tone: "decline" },
        ],
      },
      grant: {
        say: [
          ["chef", "Done. It's untouchable now.", "nod"],
          ["chef", "It's already insufferable. Floating on top of the broth like it owns the place."],
        ],
      },
      grounds: {
        say: [
          ["chef", "It claims it came from a different packet. Technically, a foreign broth."],
          ["chef", "Then a dumpling threatened legal action. On whose behalf, nobody knows. Including the dumpling.", "flat"],
        ],
      },
      leave: { say: [["chef", "Smart. You don't want to be called as a witness."]] },
      shut: {
        say: [
          ["chef", "I tried.", "flat"],
          ["chef", "It's the only one in this kitchen actually shipping anything."],
          ["chef", "Worse, its bowls are better than mine. I'm not ready to talk about it."],
        ],
      },
      know: { say: [["chef", "Correct. Plausible deniability."]] },
    },
  },
  {
    id: "bk-kitchen-status",
    kind: "chat",
    theme: "absurd",
    start: "open",
    nodes: {
      open: {
        say: [
          ["chef", "Weekly status from the kitchen. Nobody asked. I'm doing it anyway."],
          ["chef", "First: the universe is still expanding. Poor capacity planning. Not our team."],
        ],
        next: "ladle",
      },
      ladle: {
        say: [["chef", "Second: the ladle has requested a transfer. To a bigger pot, in a better neighborhood.", "sigh"]],
        ask: [
          { say: "Approve it.", to: "approve", tone: "absurd" },
          { say: "Ask it to stay.", to: "stay", tone: "content" },
          { say: "What happened to the previous spoon?", to: "spoon", tone: "playful" },
          { say: "Skip the status update.", to: "skip", tone: "decline" },
        ],
      },
      approve: {
        say: [["chef", "Can't. Nobody else knows where anything is. It's a single point of failure, and it knows it.", "flat"]],
        next: "soup",
      },
      stay: {
        say: [
          ["chef", "I did. It wants a title. 'Principal Ladle.'"],
          ["chef", "Fine. It costs nothing. That's how most titles work.", "shrug"],
        ],
        next: "soup",
      },
      spoon: {
        say: [
          ["chef", "We don't talk about the previous spoon.", "stare"],
          ["stage", "The chef stirs slowly, looking at nothing in particular."],
          ["chef", "…It knows what it did."],
        ],
      },
      skip: { say: [["chef", "Gladly. Nobody reads these anyway."]] },
      soup: {
        say: [
          ["chef", "Last item. For about four minutes tonight, the soup was a stakeholder."],
          ["chef", "It wanted to be kept informed. I kept it warm instead. Seemed to work."],
        ],
        ask: [
          { say: "That's how stakeholders work.", to: "agree", tone: "agree" },
          { say: "Did it approve anything?", to: "approved", tone: "playful" },
          { say: "And how are you doing?", to: "you", tone: "open" },
          { say: "Meeting adjourned.", to: "adjourned", tone: "redirect" },
        ],
      },
      agree: { say: [["chef", "Warm and informed. Mostly warm.", "nod"]] },
      approved: {
        say: [
          ["chef", "The roadmap. Then it boiled over.", "flat"],
          ["chef", "We're calling that a reorg."],
        ],
      },
      you: {
        say: [
          ["chef", "Me?", "brow"],
          ["stage", "He sets down a small bowl of his own and leans on the counter."],
          ["chef", "Fine. I talk to soup. It's the most honest working relationship I've ever had.", "smile"],
        ],
        do: "chefBowl",
      },
      adjourned: { say: [["chef", "Adjourned. No action items.", "nod"]] },
    },
  },
  {
    id: "bk-mushroom-pitch",
    kind: "chat",
    theme: "absurd",
    start: "open",
    nodes: {
      open: {
        say: [["chef", "A mushroom came to me this afternoon with a business proposal.", "stare"]],
        ask: [
          { say: "What's the pitch?", to: "pitch", tone: "playful" },
          { say: "Did you sign anything?", to: "sign", tone: "open" },
          { say: "Please don't tell me.", to: "no", tone: "decline" },
        ],
      },
      pitch: {
        say: [
          ["chef", "Uber, but for umami.", "flat"],
          ["chef", "It wants to disrupt the broth. From inside the broth."],
        ],
        ask: [
          { say: "Fund it.", to: "fund", tone: "absurd" },
          { say: "That's just being a mushroom.", to: "just", tone: "disagree" },
          { say: "Pass.", to: "pass", tone: "decline" },
        ],
      },
      fund: {
        say: [
          ["chef", "Done."],
          ["stage", "Across the street, a lantern flickers on over a noodle shop that wasn't there a minute ago."],
          ["chef", "It pivoted. It's my competitor now.", "sigh"],
        ],
        do: "rival",
      },
      just: {
        say: [
          ["chef", "…You're right. It's just being a mushroom.", "stare"],
          ["chef", "I sat through too many pitches. I can't tell anymore."],
        ],
      },
      pass: { say: [["chef", "Same. I put it back in the soup. It doesn't know it was rejected. It's happier that way."]] },
      sign: {
        say: [
          ["chef", "Only a napkin. The cat witnessed it.", "cat"],
          ["chef", "Legally, I think I now own a mushroom. Or it owns me. The napkin is unclear."],
        ],
      },
      no: { say: [["chef", "Fine. It's under embargo anyway."]] },
    },
  },
  {
    id: "bk-cat-review",
    kind: "chat",
    theme: "absurd",
    start: "open",
    nodes: {
      open: {
        say: [["chef", ["I've been writing the cat's performance review.", "It's review season. I've started on the cat."], "think"]],
        ask: [
          { say: "How's he doing?", to: "how", tone: "open" },
          { say: "Did you review yourself too?", to: "self", tone: "playful" },
          { say: "Leave him out of it.", to: "leave", tone: "decline" },
        ],
      },
      how: {
        say: [
          ["chef", "Slept fourteen hours. Ate twice. Ignored three customers and a moth."],
          ["chef", "Escalated nothing. Broke nothing. Shipped nothing."],
          ["chef", "His self-assessment just says 'mrrp'.", "flat"],
        ],
        ask: [
          { say: "Fire him.", to: "fire", tone: "absurd" },
          { say: "Promote him.", to: "promote", tone: "playful" },
          { say: "Maybe he's onto something.", to: "onto", tone: "content" },
        ],
      },
      fire: {
        say: [["chef", "I tried once. He looked at me, and somehow I was the one who left the room.", "flat"]],
        recall: { if: "cat-company", say: [["chef", "Can't. He owns the company now. Singapore. I've seen the paperwork.", "flat"]] },
      },
      promote: {
        say: [
          ["chef", "Again?", "sigh"],
          ["stage", "The cat is suddenly wearing a tiny chef's hat. Nobody saw it happen."],
          ["chef", "He'll be my manager by Thursday. He'd be a good one. He never schedules anything."],
        ],
        do: "catHat",
      },
      onto: {
        say: [
          ["stage", "The chef looks at the cat for a long moment. The cat does not look back."],
          ["chef", "Perhaps the cat is not lazy. Perhaps he simply understands the requirements.", "think"],
          ["stage", "The rain goes on. Nobody says anything for a while."],
        ],
      },
      self: { say: [["chef", "I did. 'Meets expectations. Expectations were soup.'", "smile"]] },
      leave: { say: [["chef", "Fair. He'd want it that way."]] },
    },
  },
];
