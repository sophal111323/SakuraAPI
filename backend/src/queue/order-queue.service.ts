import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { RedisService } from '../redis/redis.service';
import { OrderDispatchJobData } from './interfaces/order-job.interface';

export const ORDERS_QUEUE_NAME = 'orders-queue';

@Injectable()
export class OrderQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderQueueService.name);
  private queue: Queue<OrderDispatchJobData> | null = null;
  private isAvailable = false;

  constructor(private readonly redisService: RedisService) {}

  async onModuleInit() {
    try {
      const connection = this.redisService.getConnectionOptions();
      this.queue = new Queue<OrderDispatchJobData>(ORDERS_QUEUE_NAME, {
        connection,
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: {
            age: 86400, // 24 hours
            count: 1000,
          },
          removeOnFail: {
            age: 604800, // 7 days
            count: 5000,
          },
        },
      });

      this.isAvailable = true;
      this.logger.log(`✓ BullMQ Order Queue initialized: [${ORDERS_QUEUE_NAME}]`);
    } catch (err: any) {
      this.isAvailable = false;
      this.logger.warn(`⚠️ Failed to initialize BullMQ Order Queue: ${err.message}`);
    }
  }

  async onModuleDestroy() {
    if (this.queue) {
      await this.queue.close().catch(() => {});
      this.queue = null;
      this.isAvailable = false;
    }
  }

  /**
   * Checks if BullMQ queue is active and ready
   */
  isReady(): boolean {
    return this.isAvailable && this.queue !== null && this.redisService.isReady();
  }

  /**
   * Enqueues an order for background processing by workers
   */
  async addOrderDispatchJob(data: OrderDispatchJobData): Promise<string | null> {
    if (!this.queue) {
      this.logger.warn(`Queue not ready, cannot enqueue order ${data.orderNumber}`);
      return null;
    }

    try {
      const job = await this.queue.add('dispatch-order', data, {
        jobId: `order-${data.orderNumber}`,
      });
      this.logger.log(`📥 Enqueued order ${data.orderNumber} into BullMQ (Job ID: ${job.id})`);
      return job.id ? String(job.id) : null;
    } catch (err: any) {
      this.logger.error(`Error enqueuing order ${data.orderNumber}: ${err.message}`);
      return null;
    }
  }

  /**
   * Retrieves queue metrics for health and admin monitoring
   */
  async getQueueStats(): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
  }> {
    if (!this.queue) {
      return { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 };
    }
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
      this.queue.getDelayedCount(),
    ]);

    return { waiting, active, completed, failed, delayed };
  }
}
