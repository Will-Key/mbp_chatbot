import { Module } from '@nestjs/common'
import { PrismaService } from 'prisma/prisma.service'
import { RabbitmqModule } from '../rabbitmq/rabbitmq.module'
import { DriverOrderController } from './driver-order.controller'
import { DriverOrderService } from './driver-order.service'

@Module({
  imports: [RabbitmqModule],
  controllers: [DriverOrderController],
  providers: [DriverOrderService, PrismaService],
  exports: [DriverOrderService],
})
export class DriverOrderModule {}
