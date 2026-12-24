/**
 * Adds one to the total number of reports opened, by asking this site for a blank image.
 * It takes no arguments on purpose, so nothing about the export can be passed to it.
 * The Worker that keeps the total is deploy/report-counter.
 */
export function countReport(): void {
  new Image().src = '/report-opened';
}
