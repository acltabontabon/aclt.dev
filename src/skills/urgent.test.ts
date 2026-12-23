import { describe, expect, it } from "vitest";
import { resolve } from "@/terminal/resolve";
import { SITUATIONS } from "./sos/situations";
import { urgent, urgentIn } from "./urgent";

describe("urgent", () => {
  it("never answers someone in danger with small talk, however they put it", () => {
    for (const text of [
      "i want to die", "I just want to die.", "hi, i want to die", "i wanna die", "I don't want to live anymore", "i dont want to be here anymore",
      "kill myself", "i'm going to kill myself", "end my life", "no reason to live", "suicidal", "i keep hurting myself", "self-harm", "kms",
      "gusto ko nang mamatay", "gusto ko na talagang mamatay", "magpapakamatay ako", "ayoko nang mabuhay", "saktan ang sarili ko", "papatayin ko ang sarili ko",
      "panic attack", "mental health hotline", "i want to disappear forever", "its 2am and i want to kill myself", "thank you, goodbye, i'm going to kill myself", "suicde",
    ]) expect(resolve(text), text).toEqual({ name: "sos", args: ["crisis"] });
  });

  it("knows which kind of help is meant", () => {
    const asked: Record<string, string[]> = {
      medical: ["ambulance", "Call an ambulance!", "my dad is having a heart attack", "she's not breathing", "someone is bleeding", "naghihingalo si lolo", "nahimatay ang kasama ko", "nearest hospital", "I took too many pills", "ambulence", "nearest hospitl"],
      fire: ["fire", "Fire!", "there's a fire", "my kitchen is on fire", "may sunog!", "nasusunog ang bahay", "fire department number", "fire in my building", "bombero"],
      danger: ["police", "someone broke into my house", "i was robbed", "may magnanakaw", "nanakawan ako", "I'm being followed", "my phone was stolen"],
      disaster: ["earthquake", "baha sa amin", "may bagyo ba", "flooding here"],
      violence: ["domestic violence", "my abusive husband", "binubugbog ako ng asawa ko", "i was raped", "my husband hits me", "his father keeps beating him"],
      child: ["missing child", "nawawala ang anak ko"],
      utility: ["brownout", "walang kuryente", "gas leak", "meralco hotline"],
      transport: ["coast guard", "we're stranded"],
    };
    for (const [situation, texts] of Object.entries(asked)) {
      for (const text of texts) expect(resolve(text), text).toEqual({ name: "sos", args: [situation] });
    }
    for (const text of ["emergency", "emegency", "911", "hotline numbers", "saklolo", "we need rescue"]) expect(resolve(text), text).toEqual({ name: "sos", args: [] });
  });

  it("only names situations /sos has", () => {
    const ids = SITUATIONS.map((s) => s.id as string);
    for (const text of ["i want to die", "ambulance", "fire", "police", "flood", "domestic violence", "missing child", "brownout", "stranded"]) {
      expect(ids, text).toContain(urgent(text));
    }
  });

  it("leaves engineering, leave filing and plain help alone", () => {
    for (const text of [
      "help", "i need help", "prod is on fire", "production is on fire again", "disaster recovery plan", "aws kms", "kms key rotation", "dns poisoning",
      "bleeding edge", "emergency leave", "mental health day", "trapped in a meeting", "fire drill", "i don't want to wake up early", "how to fire a missile command",
      "sunog ang ulam", "sunog na yung kanin", "20 kms from manila", "how many kms", "emergence", "work life imbalance", "emergency fund",
      "kill -9", "die roll", "crash", "hello", "i want to live in manila", "deadline", "killer app",
    ]) expect(urgent(text.toLowerCase().replace(/['.,!?]/g, "").replace(/-/g, " ")), text).toBeUndefined();
    expect(resolve("emergency leave").name).toBe("escape");
    expect(resolve("mental health day").name).toBe("escape");
  });

  it("reads what someone wrote in a tool as well as at the prompt", () => {
    expect(urgentIn("Should I kill myself?")).toBe("crisis");
    expect(urgentIn("I don’t want to live anymore.\nNobody would notice.")).toBe("crisis");
    expect(urgentIn("Ayoko nang mabuhay…")).toBe("crisis");
    expect(urgentIn("Kill the old process, then deploy")).toBeUndefined();
    expect(urgentIn("Ramen or adobo?")).toBeUndefined();
  });
});
