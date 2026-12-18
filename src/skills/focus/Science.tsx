import type { CSSProperties, ReactNode } from "react";
import f from "./focus.module.css";

/**
 * Why /focus is built the way it is: each choice as a small drawing, a few
 * words and one line, with its study named underneath (the whole citation
 * on hover). Small studies, mostly, and the page says so. Add a feature to
 * /focus only with a study behind it, and add the study here.
 */

interface Reason {
  icon: ReactNode;
  title: string;
  line: string;
  /** Short name, and the whole citation. */
  source: [string, string][];
}

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const REASONS: Reason[] = [
  {
    icon: (
      <g {...stroke}>
        <path d="M3 17a5 5 0 0 1 10 0M14 17a3.5 3.5 0 0 1 7 0" />
        <path d="M2 17h20" />
      </g>
    ),
    title: "Breaks, on a schedule",
    line: "Fixed breaks got the same work done sooner, in a better mood.",
    source: [
      ["Biwer et al. 2023", "Biwer et al., 2023, “Understanding effort regulation: Comparing ‘Pomodoro’ breaks and self-regulated breaks”, British Journal of Educational Psychology"],
      ["Ariga & Lleras 2011", "Ariga & Lleras, 2011, “Brief and rare mental ‘breaks’ keep you focused”, Cognition"],
    ],
  },
  {
    icon: (
      <g {...stroke}>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="3.5" />
        <circle cx="12" cy="12" r="0.6" fill="currentColor" />
      </g>
    ),
    title: "One thing, named",
    line: "A concrete intention gets you started; switching leaves attention behind.",
    source: [
      ["Gollwitzer 1999", "Gollwitzer, 1999, “Implementation intentions: Strong effects of simple plans”, American Psychologist"],
      ["Leroy 2009", "Leroy, 2009, “Why is it so hard to do my work? The challenge of attention residue”, Organizational Behavior and Human Decision Processes"],
    ],
  },
  {
    icon: (
      <g {...stroke}>
        <path d="M6 3h9l3 3v15H6z" />
        <path d="M9 10h6M9 14h6M9 18h3" />
      </g>
    ),
    title: "Park stray thoughts",
    line: "Write the nagging task down, and it stops interrupting this one.",
    source: [["Masicampo & Baumeister 2011", "Masicampo & Baumeister, 2011, “Consider it done! Plan making can eliminate the cognitive effects of unfulfilled goals”, Journal of Personality and Social Psychology"]],
  },
  {
    icon: (
      <g {...stroke}>
        <circle cx="12" cy="12" r="3" />
        <circle cx="12" cy="12" r="6.5" strokeDasharray="1 2.4" />
        <circle cx="12" cy="12" r="10" strokeDasharray="0.6 3" />
      </g>
    ),
    title: "Breathe first",
    line: "Two breaths in, one long out: it lifted mood more than meditation.",
    source: [["Balban et al. 2023", "Balban et al., 2023, “Brief structured respiration practices enhance mood and reduce physiological arousal”, Cell Reports Medicine"]],
  },
  {
    icon: (
      <g {...stroke}>
        <path d="M2 13l5-6 4 4 3-3 8 5" />
        <path d="M3 17c2-1 4 1 6 0s4-1 6 0 4 1 6 0M5 20.5c2-.8 3.5.8 5 0s3.5-.8 5 0" />
      </g>
    ),
    title: "A far view over water",
    line: "Scenes with water rate most restorative; slow drift rests the eye.",
    source: [
      ["White et al. 2010", "White et al., 2010, “Blue space: The importance of water for preference, affect, and restorativeness ratings of natural and built scenes”, Journal of Environmental Psychology"],
      ["Kaplan 1995", "Kaplan, 1995, “The restorative benefits of nature: Toward an integrative framework”, Journal of Environmental Psychology"],
    ],
  },
  {
    icon: (
      <g {...stroke}>
        <path d="M2 18l3-4 2 2 3-6 2 3 2-2 3 4 2-1 3 4" />
      </g>
    ),
    title: "Ridges, just rough enough",
    line: "Nature's mid-range fractals calm people; these ridgelines are tuned to them.",
    source: [["Taylor 2006", "Taylor, 2006, “Reduction of physiological stress using fractal art and architecture”, Leonardo"]],
  },
  {
    icon: (
      <g {...stroke}>
        <path d="M12 21V11" />
        <path d="M12 14c-4 0-6-3-6-7 4 0 6 3 6 7zM12 12c0-3 2-5 5-5 0 3-2 5-5 5z" />
      </g>
    ),
    title: "Rest on something green",
    line: "Forty seconds of meadow, or birdsong, and attention comes back.",
    source: [
      ["Lee et al. 2015", "Lee et al., 2015, “40-second green roof views sustain attention: The role of micro-breaks within attention restoration theory”, Journal of Environmental Psychology"],
      ["Van Hedger et al. 2019", "Van Hedger et al., 2019, “Of cricket chirps and car horns: The effect of nature sounds on cognitive performance”, Psychonomic Bulletin & Review"],
    ],
  },
  {
    icon: (
      <g {...stroke}>
        <circle cx="12" cy="12" r="3.5" />
        <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
      </g>
    ),
    title: "A light that breathes",
    line: "The water glints swell every ten seconds: the pace of resonant breathing.",
    source: [["Lehrer & Gevirtz 2014", "Lehrer & Gevirtz, 2014, “Heart rate variability biofeedback: how and why does it work?”, Frontiers in Psychology"]],
  },
  {
    icon: (
      <g {...stroke}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </g>
    ),
    title: "A clock that keeps still",
    line: "Movement in the corner of your eye takes attention. So: minutes.",
    source: [["Abrams & Christ 2003", "Abrams & Christ, 2003, “Motion onset captures attention”, Psychological Science"]],
  },
  {
    icon: (
      <g {...stroke}>
        <path d="M9 18V5l10-2v13" />
        <circle cx="6.5" cy="18" r="2.5" />
        <circle cx="16.5" cy="16" r="2.5" />
      </g>
    ),
    title: "Music that asks nothing",
    line: "Slow, soft, wordless, no beat, nothing that clashes. Never the same twice.",
    source: [
      ["Thompson et al. 2012", "Thompson, Schellenberg & Letnic, 2012, “Fast and loud background music disrupts reading comprehension”, Psychology of Music"],
      ["Kämpfe et al. 2011", "Kämpfe, Sedlmeier & Renkewitz, 2011, “The impact of background music on adult listeners: a meta-analysis”, Psychology of Music"],
      ["Eno 1978", "Eno, 1978, Music for Airports: ambient music should be “as ignorable as it is interesting”"],
    ],
  },
  {
    icon: (
      <g {...stroke}>
        <path d="M2 12c2-4 3 4 5 0s3 4 5 0 3 4 5 0 3 4 5 0" />
      </g>
    ),
    title: "Steady sound, no words",
    line: "Even noise helps some people concentrate; speech in the room doesn't.",
    source: [["Söderlund et al. 2007", "Söderlund et al., 2007, “Listen to the noise: noise is beneficial for cognitive performance in ADHD”, Journal of Child Psychology and Psychiatry"]],
  },
  {
    icon: (
      <g {...stroke}>
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
        <circle cx="12" cy="12" r="2.8" />
      </g>
    ),
    title: "Rest your eyes",
    line: "Every rest: something six metres away, for twenty seconds.",
    source: [["AAO", "The 20-20-20 rule, American Academy of Ophthalmology"]],
  },
];

export function Science() {
  return (
    <details className={f.science}>
      <summary>
        <span className={f.scienceTitle}>Why it works this way, allegedly</span>
        <span className={f.scienceIcons} aria-hidden="true">
          {REASONS.map((r) => (
            <svg key={r.title} viewBox="0 0 24 24">
              {r.icon}
            </svg>
          ))}
        </span>
      </summary>
      <ul className={f.reasons}>
        {REASONS.map((r, i) => (
          <li key={r.title} className={f.reason} style={{ "--i": i } as CSSProperties}>
            <svg className={f.reasonIcon} viewBox="0 0 24 24" aria-hidden="true">
              {r.icon}
            </svg>
            <p className={f.reasonTitle}>{r.title}</p>
            <p className={f.reasonLine}>{r.line}</p>
            <p className={f.reasonSource}>
              {r.source.map(([short, full], i) => (
                <span key={short}>
                  {i > 0 && " · "}
                  <cite title={full}>{short}</cite>
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
      <p className={f.scienceNote}>Small studies, mostly students and lab tasks. It's a timer, not a treatment.</p>
    </details>
  );
}
