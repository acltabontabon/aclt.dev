import { useEffect, useState } from "react";
import { payrollDate } from "../capitalism/state";
import { read, write } from "../lib/storage";
import { SOS_KEY } from "../sos/usePlace";
import { DEFAULT, OFFERED, type readArgs } from "./args";
import { marketInfo, type MarketId } from "./data";
import { numerals } from "./format";
import { reading, type Entry } from "./instrument";
import { borrow, CAPITALISM_KEY, cleanStored, EMPTY, guessMarket, STORE_KEY, type Borrowed, type Period } from "./state";

type Pay = Entry & { origin?: string };
type Wallet = Partial<Record<MarketId, Pay>>;

/** One editable entry per currency in memory. Only a deliberate save writes a snapshot.
 * Switching markets never reinterprets an amount or grants consent for another salary. */
export function usePay(asked: ReturnType<typeof readArgs>) {
  const [market, setMarket] = useState<MarketId>(asked.market ?? "PH");
  const [occupation, setOccupation] = useState(asked.occupation?.id ?? DEFAULT);
  const [wallet, setWallet] = useState<Wallet>({});
  const [periods, setPeriods] = useState<Partial<Record<MarketId, Period>>>({});
  const [saved, setSaved] = useState(EMPTY);
  const [lent, setLent] = useState<Borrowed | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const stored = read(STORE_KEY, EMPTY, cleanStored);
    const capital = read<unknown>(CAPITALISM_KEY, null, (x) => x);
    const borrowed = borrow(capital, payrollDate(Date.now()));
    const place =
      asked.market ??
      stored.market ??
      guessMarket({ capitalism: !!borrowed, sos: read(SOS_KEY, false, (x) => x !== null), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    setMarket(place);
    if (!asked.occupation && OFFERED.some((o) => o.id === stored.occupation)) setOccupation(stored.occupation);
    setLent(borrowed);
    const entries: Wallet = {};
    if (borrowed?.kind === "gross")
      entries.PH = { text: numerals.format(borrowed.amount), unit: "month", origin: "Monthly basic pay from /capitalism. Allowances may be missing." };
    if (stored.market && stored.remember) {
      const unit = stored.enteredPer ?? stored.per ?? marketInfo(stored.market).says;
      entries[stored.market] = { text: stored.amount, unit, origin: "Restored from this browser." };
    }
    // typed with the question: that's the pay being asked about, whatever was here before
    if (asked.pay) entries[place] = { text: asked.pay.text, unit: asked.pay.per ?? marketInfo(place).says };
    setWallet(entries);
    setSaved(stored);
    setPeriods({ ...(stored.market && stored.per && { [stored.market]: stored.per }), ...(asked.pay && { [place]: entries[place]!.unit }) });
    // only a removal (here, or everything from /privacy) clears: another tab saving, or /capitalism remembering as it's typed, must not wipe what's typed here
    const clear = (e: StorageEvent) => {
      if (e.newValue !== null) return;
      if (e.key === STORE_KEY || e.key === null) {
        setSaved(EMPTY);
        setWallet({});
        setStatus("");
      }
      if (e.key === CAPITALISM_KEY || e.key === null) {
        setLent(null);
        setWallet((old) => (old.PH?.origin?.includes("/capitalism") ? { ...old, PH: undefined } : old));
      }
    };
    window.addEventListener("storage", clear);
    return () => window.removeEventListener("storage", clear);
  }, [asked]);
  const info = marketInfo(market);
  const per = periods[market] ?? info.says;
  const entry = wallet[market] ?? { unit: per, text: "" };
  const salary = reading(entry, per, market);
  const entered = reading(entry, entry.unit, market).value;
  const unchanged =
    saved.remember &&
    saved.market === market &&
    saved.occupation === occupation &&
    saved.per === per &&
    (saved.enteredPer ?? saved.per) === entry.unit &&
    entered !== null &&
    saved.amount === numerals.format(entered);
  function edit(text: string, unit: Period = per, origin?: string) {
    setWallet((old) => ({ ...old, [market]: { text, unit, origin } }));
    setStatus("");
  }
  function save() {
    if (!entered) return;
    const next = { occupation, market, amount: numerals.format(entered), enteredPer: entry.unit, per, remember: true };
    if (write(STORE_KEY, next)) {
      setSaved(next);
      setStatus("Saved this salary only. Later edits stay private until saved.");
    } else setStatus("Couldn’t save in this browser.");
  }
  function forget() {
    if (!write(STORE_KEY, undefined)) {
      setStatus("Couldn’t clear browser storage.");
      return;
    }
    setWallet({});
    setSaved(EMPTY);
    setStatus(lent ? "Cleared here. /capitalism still has its own copy." : "Cleared from /underpaid.");
    setLent(null);
  }
  return {
    unchanged,
    market,
    info,
    occupation,
    setOccupation,
    per,
    entry,
    salary,
    edit,
    save,
    forget,
    status,
    saved,
    lent,
    setMarket: (m: MarketId) => {
      setMarket(m);
      setStatus("");
    },
    setPer: (p: Period) => {
      setPeriods((old) => ({ ...old, [market]: p }));
      setStatus("");
    },
  };
}
