// Minimal stand-in for the drizzle `db` export of @workspace/db so route
// handlers can run without Postgres. Every awaited query resolves to the next
// scripted result (FIFO); every query records its operation, table and
// set()/values() payloads so tests can assert what would have been written.

export type RecordedQuery = {
  op: "select" | "insert" | "update" | "delete";
  table?: unknown;
  set?: unknown;
  values?: unknown;
};

export const queue: unknown[][] = [];
export const queries: RecordedQuery[] = [];

export function reset(): void {
  queue.length = 0;
  queries.length = 0;
}

export function respond(...results: unknown[][]): void {
  queue.push(...results);
}

function chain(op: RecordedQuery["op"], table?: unknown): unknown {
  const query: RecordedQuery = { op, table };
  queries.push(query);

  const proxy: unknown = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          const result = queue.length > 0 ? queue.shift() : [];
          return (
            onFulfilled: (value: unknown) => unknown,
            onRejected: (reason: unknown) => unknown,
          ) => Promise.resolve(result).then(onFulfilled, onRejected);
        }

        return (...args: unknown[]) => {
          if (prop === "from") query.table = args[0];
          if (prop === "set") query.set = args[0];
          if (prop === "values") query.values = args[0];
          return proxy;
        };
      },
    },
  );

  return proxy;
}

export const db = {
  select: () => chain("select"),
  insert: (table: unknown) => chain("insert", table),
  update: (table: unknown) => chain("update", table),
  delete: (table: unknown) => chain("delete", table),
};
