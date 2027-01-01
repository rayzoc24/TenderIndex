declare module "node:sqlite" {
  export interface SQLiteStatement {
    all(...params: unknown[]): Record<string, unknown>[];
    get(...params: unknown[]): Record<string, unknown> | undefined;
  }

  export class DatabaseSync {
    constructor(location: string, options?: { readOnly?: boolean });
    prepare(sql: string): SQLiteStatement;
    close(): void;
  }
}
