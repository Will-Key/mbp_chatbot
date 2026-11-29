import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  UseGuards,
} from '@nestjs/common'
import { RabbitmqService } from '../rabbitmq/rabbitmq.service'
import { AdminTokenGuard } from '../shared/admin-token.guard'
import { SyncOrdersDto } from './dto/sync-orders.dto'

/** A year of history is already far more than the bonus rules ever look at. */
const MAX_RANGE_DAYS = 366
const DAY_IN_MS = 24 * 60 * 60 * 1000

@Controller('driver-order')
export class DriverOrderController {
  private readonly logger = new Logger(DriverOrderController.name)

  constructor(private readonly rabbitmqService: RabbitmqService) {}

  /**
   * Backfills orders booked in [from, to). Returns as soon as the work is
   * scheduled: a month is ~35k orders, far more than an HTTP request should
   * hold open. Progress is one SyncJobLog row per day, readable on
   * GET /sync-job-log.
   */
  @Post('sync')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(AdminTokenGuard)
  syncOrders(@Body() body: SyncOrdersDto) {
    const from = this.parseDate(body?.from, 'from')
    const to = this.parseDate(body?.to, 'to')

    if (from.getTime() >= to.getTime()) {
      throw new BadRequestException('"from" must be earlier than "to"')
    }

    const days = (to.getTime() - from.getTime()) / DAY_IN_MS
    if (days > MAX_RANGE_DAYS) {
      throw new BadRequestException(
        `The range covers ${Math.ceil(days)} days; ${MAX_RANGE_DAYS} is the maximum`,
      )
    }

    const windows = this.rabbitmqService.planOrderSyncWindows(from, to)

    this.logger.log(
      `Order backfill requested for ${from.toISOString()} -> ${to.toISOString()} (${windows.length} day window(s))`,
    )

    // Deliberately not awaited: the caller gets the plan now and follows
    // progress through the sync logs.
    void this.rabbitmqService
      .syncYangoOrdersRange(from, to)
      .catch((error) =>
        this.logger.error(`Order backfill failed to start: ${error}`),
      )

    return {
      accepted: true,
      from: from.toISOString(),
      to: to.toISOString(),
      windows: windows.map((window) => window.label),
      followProgress: 'GET /sync-job-log?limit=50',
    }
  }

  /** Accepts YYYY-MM-DD (read as UTC midnight) or a full ISO timestamp. */
  private parseDate(value: unknown, field: string): Date {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new BadRequestException(`"${field}" is required`)
    }

    const raw = value.trim()
    const normalised = /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? `${raw}T00:00:00.000Z`
      : raw
    const parsed = new Date(normalised)

    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(
        `"${field}" is not a valid date: ${raw}. Use YYYY-MM-DD or an ISO timestamp.`,
      )
    }

    return parsed
  }
}
