declare module "bun:test" {
  export function beforeEach(fn: () => void | Promise<void>): void;
  export function afterEach(fn: () => void | Promise<void>): void;
  export function describe(name: string, fn: () => void): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
  export function expect<T>(value: T): {
    readonly toBe: (expected: unknown) => void;
    readonly toEqual: (expected: unknown) => void;
    readonly toBeDefined: () => void;
    readonly toBeUndefined: () => void;
    readonly toBeNull: () => void;
    readonly toContain: (expected: string) => void;
    readonly toBeGreaterThanOrEqual: (expected: number) => void;
    readonly toBeLessThanOrEqual: (expected: number) => void;
    readonly not: {
      readonly toBeNull: () => void;
      readonly toContain: (expected: string) => void;
    };
  };
}
