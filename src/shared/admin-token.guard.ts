import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common'
import { timingSafeEqual } from 'crypto'
import { Request } from 'express'

const TOKEN_HEADER = 'x-admin-token'

/**
 * Protects the operator-only routes. The app has no other authentication and
 * is reachable from the internet, so an unprotected sync endpoint would let
 * anyone burn the park's Yango API quota.
 *
 * Fails closed: with no ADMIN_API_TOKEN configured, the route is refused
 * rather than left open.
 */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  private readonly logger = new Logger(AdminTokenGuard.name)

  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.ADMIN_API_TOKEN

    if (!expected) {
      this.logger.error(
        'ADMIN_API_TOKEN is not set; refusing the admin request',
      )
      throw new ForbiddenException()
    }

    const request = context.switchToHttp().getRequest<Request>()
    const header = request.headers[TOKEN_HEADER]
    const received = Array.isArray(header) ? header[0] : header

    if (!received || !this.matches(received, expected)) {
      this.logger.warn('Admin request with a missing or invalid token')
      throw new ForbiddenException()
    }

    return true
  }

  private matches(received: string, expected: string): boolean {
    const receivedBuffer = Buffer.from(received)
    const expectedBuffer = Buffer.from(expected)
    // timingSafeEqual throws on a length mismatch.
    if (receivedBuffer.length !== expectedBuffer.length) return false
    return timingSafeEqual(receivedBuffer, expectedBuffer)
  }
}
