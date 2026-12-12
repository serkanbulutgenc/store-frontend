/** A Variant's option values as one line (`Siyah · M`), however many Options its class has. */
export const optionsText = (options: readonly { value: string }[], separator = " · "): string =>
  options.map((o) => o.value).join(separator);
