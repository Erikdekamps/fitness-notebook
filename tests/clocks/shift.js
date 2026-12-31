/** Makes a Node process believe that it started at PRETEND_NOW ("2027-01-01T00:00:30", local time). The clock runs on from there. */
const RealDate = Date;
const ahead = new RealDate(process.env.PRETEND_NOW).getTime() - RealDate.now();

globalThis.Date = /** @type {DateConstructor} */ (class extends RealDate {
  /** @param {any[]} args */
  constructor(...args) {
    if (args.length) super(.../** @type {[any]} */ (args));
    else super(RealDate.now() + ahead);
  }

  static now() {
    return RealDate.now() + ahead;
  }
});
