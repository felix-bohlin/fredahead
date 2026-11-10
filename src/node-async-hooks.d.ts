// The one Node API the app uses (Workers provides it with nodejs_compat).
// Declared here because the app is typed with Workers types, not @types/node.
declare module "node:async_hooks" {
  export class AsyncLocalStorage<T> {
    getStore(): T | undefined
    run<R>(store: T, callback: () => R): R
  }
}
