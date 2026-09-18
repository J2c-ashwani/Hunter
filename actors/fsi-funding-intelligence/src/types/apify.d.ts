/**
 * Type declarations for Apify SDK in FSI Funding Intelligence Actor
 */

declare module 'apify' {
  export interface ChargeOptions {
    eventName: string;
    count?: number;
  }

  export class Actor {
    static init(): Promise<void>;
    static exit(options?: { exitCode?: number; statusMessage?: string }): Promise<void>;
    static fail(error?: any): Promise<void>;
    static getInput<T = Record<string, unknown>>(): Promise<T | null>;
    static pushData(data: Record<string, unknown> | Record<string, unknown>[]): Promise<void>;
    static setValue(key: string, value: unknown): Promise<void>;
    static charge(options: ChargeOptions): Promise<void>;
    static isAtHome(): boolean;
    static log: {
      info(msg: string, ...args: any[]): void;
      warning(msg: string, ...args: any[]): void;
      error(msg: string, ...args: any[]): void;
    };
  }
}
