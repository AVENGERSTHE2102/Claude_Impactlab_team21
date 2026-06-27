/**
 * Durable ingest queue drain.
 *
 * Picks up any PENDING items from the ingest queue (stored via enqueueIngest)
 * and runs them through the full processReport pipeline. Marks each DONE or
 * ERROR so the item is not reprocessed on the next drain call.
 */

import { pendingIngest, markIngest } from '../store2';
import { processReport, type ProcessReportInput } from './pipeline';

/** Drain all pending ingest items. Returns the count of items processed. */
export async function drainIngest(): Promise<number> {
  const pending = pendingIngest();
  let count = 0;

  for (const item of pending) {
    try {
      await processReport(item.payload as unknown as ProcessReportInput);
      markIngest(item.id, 'DONE');
      count++;
    } catch {
      markIngest(item.id, 'ERROR');
    }
  }

  return count;
}
