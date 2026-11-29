export class SyncOrdersDto {
  /** Inclusive. YYYY-MM-DD (UTC midnight) or a full ISO timestamp. */
  from: string
  /** Exclusive. Same formats as `from`. */
  to: string
}
