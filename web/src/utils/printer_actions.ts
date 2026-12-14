/**
 * Actions that ask the printer to do something about itself.
 *
 * These are the printer's own routines, sent as the commands the protocol
 * defines. They are here rather than inline in a component because the
 * preview and the connector both offer them, and a thing offered in two
 * places has to behave the same in both.
 */

/** The client type the actions need. */
interface PrintableClient {
  protocol: {
    labelPositioningCalibration(value: number): Promise<boolean>;
  };
}

/**
 * Ask the printer to find the label gap.
 *
 * A printer reads the label's size and type from the small NFC tag in the
 * roll, and it looks for the gap between labels with the same tag. A roll
 * with no tag has neither, so the printer does not seek the gap when the
 * lid is closed — and the first label after that lands across two labels.
 * From the second one on it is right.
 *
 * This is the printer's own positioning calibration. It feeds the paper to
 * find the gap and measures the label pitch, so the next label lands where
 * it should. It costs a little paper and, on stock with no tag, the
 * position of the label that comes out of it.
 *
 * Returns whether the printer accepted the request. A printer that does not
 * answer is not broken — it may simply not have this routine.
 */
export const alignPrinter = async (client: PrintableClient | undefined): Promise<boolean> => {
  if (client === undefined) return false;

  try {
    return await client.protocol.labelPositioningCalibration(1);
  } catch {
    return false;
  }
};
