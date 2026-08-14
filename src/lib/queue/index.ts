/**
 * Distributed Queue Abstraction (Redis / In-Memory)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

export interface QueueJob<T = any> {
  id: string;
  name: string;
  data: T;
  timestamp: string;
  attempts: number;
  maxAttempts: number;
}

export type QueueName =
  | 'DISCOVERY_QUEUE'
  | 'VERIFICATION_QUEUE'
  | 'SCORING_QUEUE'
  | 'EXECUTION_QUEUE'
  | 'PAYOUT_QUEUE';

export class DistributedQueueManager {
  private static inMemoryQueues = new Map<QueueName, QueueJob[]>();

  /**
   * Enqueues a job into the specified distributed queue
   */
  public static async enqueue<T>(
    queueName: QueueName,
    jobName: string,
    data: T,
    maxAttempts: number = 3
  ): Promise<QueueJob<T>> {
    const job: QueueJob<T> = {
      id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: jobName,
      data,
      timestamp: new Date().toISOString(),
      attempts: 0,
      maxAttempts,
    };

    if (process.env.REDIS_URL) {
      // In production with REDIS_URL configured, we can push to Redis list
      // e.g. redis.lpush(`queue:${queueName}`, JSON.stringify(job))
    }

    // In-memory queue buffer
    if (!this.inMemoryQueues.has(queueName)) {
      this.inMemoryQueues.set(queueName, []);
    }
    this.inMemoryQueues.get(queueName)!.push(job);

    return job;
  }

  /**
   * Dequeues the next pending job from the queue
   */
  public static async dequeue<T>(queueName: QueueName): Promise<QueueJob<T> | null> {
    const queue = this.inMemoryQueues.get(queueName);
    if (!queue || queue.length === 0) return null;

    const job = queue.shift() as QueueJob<T>;
    job.attempts += 1;
    return job;
  }

  /**
   * Gets queue depth/size
   */
  public static getQueueSize(queueName: QueueName): number {
    return this.inMemoryQueues.get(queueName)?.length || 0;
  }

  /**
   * Clears all queues (used in tests)
   */
  public static clearAllQueues(): void {
    this.inMemoryQueues.clear();
  }
}
