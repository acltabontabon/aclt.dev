# Just Noodles: the sound

Everything here was made for `/noodles`, ahead of time, on a laptop. Nothing is
generated in the browser, and nothing is sampled from existing recordings.

## The music

Instrumental pieces composed with **ACE-Step 1.5** (turbo DiT, 1.7B planning
model; code and weights MIT-licensed, and its authors state the model was
trained on licensed music and that its output may be used freely), run locally
from a short written description of each piece (instruments, mood, tempo, key),
always instrumental.

Each piece was generated, then chosen or rejected by measurement as well as by
its description: no words anywhere in it (checked by transcribing it), no
sudden jump in loudness, an ending that fades rather than stops, not too
repetitive, nothing that scores closer to "dramatic orchestra", "loud drums" or
"meditation drone" than to the intended style. Several takes were turned down.
The chosen ones are trimmed where needed, faded in over 2 seconds and out over
10, levelled to −20 LUFS by plain gain (peaks limited to −3 dB), and encoded as
AAC at 112 kb/s.

| File | Piece | What it is |
| --- | --- | --- |
| `somewhere-outside-production.m4a` | Somewhere Outside Production | felt piano, soft strings, guitar |
| `the-last-train-home.m4a` | The Last Train Home | melancholic felt piano |
| `another-bowl-please.m4a` | Another Bowl, Please | warm jazz guitar and upright bass |
| `one-more-cup-of-tea.m4a` | One More Cup of Tea | slow jazz ballad, piano and bass |
| `midnight-without-an-agenda.m4a` | Midnight Without an Agenda | mellow late-night keys and bass |
| `everyone-has-gone-home.m4a` | Everyone Has Gone Home | a short, sparse piano piece |

They play one at a time, with long stretches of plain rain and broth between
them, and only load when they're about to play.

## The rest

The distant rain, the simmering broth, the chopsticks, slurps, plops and the
ceramic are synthesised in the browser with the Web Audio API
(`src/terminal/noodles/sound.ts`).
