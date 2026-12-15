/**
 * The printer's error codes, and what they mean.
 *
 * A printer error is the printer refusing the job, and it arrives as a
 * number. The number is all the app has to work with, so each one that a
 * user can do something about is given a plain-language meaning.
 *
 * Error 20 — "WriteRfidFail" — is the one worth understanding properly,
 * because it is the most common complaint about this printer and the least
 * obvious from its name.
 *
 * Every NIIMBOT label roll carries a small NFC tag. The tag holds the
 * label's size, its type and how many labels are left on the roll. When a
 * print finishes, the printer writes the new count back to that tag — that
 * is what decrements the roll.
 *
 * So error 20 means: the printer tried to write the count back and the
 * write failed. It is not about the label being too wide, and it is not
 * about the label type. The usual causes are:
 *
 *   - the roll has no tag at all (plain thermal paper, or a tag that has
 *     been removed or damaged), so there is nothing to write to
 *   - the roll's tag is there but has been read too many times
 *   - the counter has run out, so the write would be refused
 *   - the printer's firmware is doing something the app cannot see
 *
 * None of those is something the app can talk the printer out of: the
 * write is the printer's own business, and the protocol has no command to
 * skip it. The commands that might have been the lever — "set the label
 * material" and "set the anti-counterfeit level" — exist in the protocol
 * with an accepted-or-rejected answer, but nothing says what their values
 * mean, and guessing at them against someone's printer is not a trade worth
 * making.
 *
 * What the app CAN do is notice the situation coming and say so, rather than
 * letting the print die with a number — and point at the way out, which is a
 * procedure rather than a setting.
 *
 * The way out, for a roll with no tag: the printer reads the tag when the
 * lid is closed, and after a successful read it keeps what it learned in
 * memory. So a genuine NIIMBOT tag goes near the reader (outside the case,
 * at the bottom, where the antenna is) for the moment the lid closes, and
 * is taken away afterwards. The printer then prints on any thermal paper.
 * It does not work with the official NIIMBOT app, which keeps the counter in
 * the cloud; it does work with this one, because the printer talks to this
 * browser and to nothing else.
 *
 * Two things follow from the tag being the source of the label's size as
 * well as the counter, and both are the printer's own doing:
 *
 *   - a roll with no tag gives the printer no measurements to seek the gap
 *     by, so the first label after the lid closes lands across two labels.
 *     The printer's own positioning calibration fixes that, and the app
 *     offers it as "find the label gap".
 *   - with no tag read, the printer dims the print head, so the label comes
 *     out faint. That one is in the firmware and cannot be reached from
 *     here.
 *
 * A few firmware versions print without a tag at all, and which ones is a
 * question of the printer rather than of the app. The library's own list of
 * tested printers records it for some models, and not for others.
 */

import type { HeartbeatData, RfidInfo } from "@mmote/niimbluelib";

/** The printer's own error code for a failed write to the roll's tag. */
export const WRITE_RFID_FAIL = 20;

/** What the app knows about the roll's tag and the printer's read of it. */
export interface RollTagState {
  /** The roll's tag, as the printer reported it. Absent when there is none. */
  tag?: RfidInfo;
  /** The printer's live report of whether it can read the paper's tag. */
  heartbeat?: HeartbeatData;
}

/**
 * Whether the printer is likely to fail to write to the roll's tag.
 *
 * The printer reports both what it read from the tag and whether the read
 * succeeded, so the app can see the problem before the print rather than
 * after it.
 */
export interface TagWarning {
  /** What is wrong, for the app to explain. */
  kind: "no_tag" | "unreadable" | "exhausted";
  /** What the printer said, in numbers, when it said anything. */
  detail?: string;
}

/**
 * Look at what the printer says about the roll's tag.
 *
 * The heart of it is the counter: the tag holds how many labels are left,
 * and a roll that has been printed to the end cannot take another write.
 */
export const inspectRollTag = (state: RollTagState): TagWarning | undefined => {
  const { tag, heartbeat } = state;

  // The printer says plainly whether it could read the tag on the paper.
  // That is the closest thing to the error itself, and it comes before the
  // print rather than after it.
  if (heartbeat?.paperRfidSuccess === false) {
    return { kind: "unreadable" };
  }

  if (tag === undefined) {
    return undefined;
  }

  if (tag.tagPresent === false) {
    return { kind: "no_tag" };
  }

  // The counter is the other thing that can run out. The printer writes the
  // new count back to the tag, and a roll with nothing left on it refuses
  // the write.
  if (tag.allPaper > 0 && tag.usedPaper >= tag.allPaper) {
    return { kind: "exhausted", detail: `${tag.usedPaper}/${tag.allPaper}` };
  }

  return undefined;
};

/**
 * The reason a printer error carries, as a number.
 *
 * The library's error carries the code in `reasonId`; the message it builds
 * has it in the text. Both are read, so the code is found whichever way the
 * error arrived.
 */
export const printerErrorCode = (error: unknown): number | undefined => {
  if (error instanceof Error) {
    const withReason = error as Error & { reasonId?: number };
    if (typeof withReason.reasonId === "number") {
      return withReason.reasonId;
    }

    const matched = /Print error (\d+)/.exec(error.message);
    if (matched !== null) {
      return Number(matched[1]);
    }
  }

  return undefined;
};

/** Whether an error is the printer failing to write to the roll's tag. */
export const isWriteRfidFail = (error: unknown): boolean =>
  printerErrorCode(error) === WRITE_RFID_FAIL;

/**
 * How far the print had got when the printer refused.
 *
 * The printer pushes its error as an unsolicited packet, so it can arrive
 * at any point in the sequence. Where it lands is the difference between
 * "nothing came out" and "the label printed and only the count was not
 * written" — which is the difference between a failed job and a cosmetic
 * complaint.
 */
export type PrintPhase =
  /** The printer was being told to start. Nothing had been sent to print. */
  | "init"
  /** The label's data was on its way to the printer. */
  | "page"
  /** The printer had said the label was finished. */
  | "finished";

/**
 * Whether a label came out, given where the printer refused.
 *
 * A tag write happens when a print finishes, so an error that lands after
 * the printer says the page is done is about the count and nothing else —
 * the label is on the paper. An error that lands before any data was sent
 * means nothing came out at all.
 */
export const labelPrintedDespite = (phase: PrintPhase): boolean | undefined => {
  switch (phase) {
    case "finished":
      return true;
    case "init":
      return false;
    case "page":
      // The data was sent, but the printer may have refused before it
      // printed. The app cannot tell, so it does not guess.
      return undefined;
  }
};
